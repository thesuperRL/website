import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

const VAULT = path.join(process.cwd(), 'website-slash-blog')

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Frontmatter {
  title?: string
  alias?: string
  aliases?: string[]
  created?: string | Date
  date?: string | Date
  tags?: string[]
  description?: string
  hide?: boolean | string
  type?: string
  [key: string]: unknown
}

export interface VaultFile {
  slug: string
  name: string
  category: string
  relativePath: string
  title: string
  content: string
  frontmatter: Frontmatter
  date: string | null
}

export interface CategoryInfo {
  name: string
  slug: string
  files: VaultFile[]
}

export interface GraphNode {
  id: string
  name: string
  type: 'root' | 'category' | 'page'
  slug?: string
  category?: string | null
  val?: number
  fx?: number
  fy?: number
  x?: number
  y?: number
  vx?: number
  vy?: number
}

export interface GraphLink {
  source: string
  target: string
  kind: 'hierarchy' | 'wikilink'
}

export interface GraphData {
  nodes: GraphNode[]
  links: GraphLink[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .replace(/--+/g, '-')
    .replace(/^-|-$/g, '')
}

function isHidden(fm: Frontmatter): boolean {
  const h = fm.hide
  return h === true || h === 'true' || h === 'yes' || h === '1'
}

function parseDate(fm: Frontmatter, filePath: string): string | null {
  const raw = fm.created ?? fm.date
  if (raw) {
    const d = new Date(raw as string)
    if (!isNaN(d.getTime())) return d.toISOString().split('T')[0]
  }
  try {
    return fs.statSync(filePath).birthtime.toISOString().split('T')[0]
  } catch {
    return null
  }
}

function displayName(fm: Frontmatter, rawName: string): string {
  return (
    (fm.alias as string | undefined) ??
    (fm.aliases as string[] | undefined)?.[0] ??
    fm.title ??
    rawName
  )
}

function collectMdFiles(dir: string, categorySlug: string): VaultFile[] {
  const files: VaultFile[] = []

  function walk(d: string) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        walk(path.join(d, entry.name))
      } else if (entry.name.endsWith('.md') && entry.name !== '.DS_Store') {
        const fullPath = path.join(d, entry.name)
        const raw = fs.readFileSync(fullPath, 'utf8')
        const { data: fm, content } = matter(raw)
        const rawName = entry.name.replace(/\.md$/, '')
        files.push({
          slug: slugify(rawName),
          name: rawName,
          category: categorySlug,
          relativePath: path.relative(VAULT, fullPath).replace(/\\/g, '/'),
          title: displayName(fm as Frontmatter, rawName),
          content,
          frontmatter: fm as Frontmatter,
          date: parseDate(fm as Frontmatter, fullPath),
        })
      }
    }
  }

  walk(dir)
  return files
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function getCategories(): CategoryInfo[] {
  if (!fs.existsSync(VAULT)) return []
  return fs.readdirSync(VAULT, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .map(e => ({
      name: e.name,
      slug: slugify(e.name),
      files: collectMdFiles(path.join(VAULT, e.name), slugify(e.name)),
    }))
}

export function getFile(categorySlug: string, fileSlug: string): VaultFile | null {
  const cats = getCategories()
  const cat = cats.find(c => c.slug === categorySlug)
  return cat?.files.find(f => f.slug === fileSlug) ?? null
}

// ---------------------------------------------------------------------------
// Graph
// ---------------------------------------------------------------------------


export function buildGraphData(categories: CategoryInfo[]): GraphData {
  const nodes: GraphNode[] = []
  const links: GraphLink[] = []

  nodes.push({ id: 'crl', name: 'CRL', type: 'root', val: 20, fx: 0, fy: 0 })

  for (const cat of categories) {
    const catId = `cat-${cat.slug}`
    nodes.push({ id: catId, name: cat.name, type: 'category', val: 10, slug: cat.slug })
    links.push({ source: 'crl', target: catId, kind: 'hierarchy' })

    for (const file of cat.files) {
      if (isHidden(file.frontmatter)) continue
      const fileId = `file-${cat.slug}-${file.slug}`
      nodes.push({
        id: fileId,
        name: file.title,
        type: 'page',
        val: 5,
        slug: file.slug,
        category: cat.slug,
      })
      links.push({ source: catId, target: fileId, kind: 'hierarchy' })

    }
  }

  return { nodes, links }
}

// ---------------------------------------------------------------------------
// Vault media
// ---------------------------------------------------------------------------

export function vaultMediaUrl(relativePath: string): string {
  return '/vault-media/' + relativePath.split('/').map(encodeURIComponent).join('/')
}

function resolveAttachment(target: string, noteDir: string): string | null {
  const inNote = path.join(noteDir, target)
  if (fs.existsSync(inNote)) return path.relative(VAULT, inNote).replace(/\\/g, '/')

  const inVault = path.join(VAULT, target)
  if (fs.existsSync(inVault)) return path.relative(VAULT, inVault).replace(/\\/g, '/')

  function search(dir: string): string | null {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        const found = search(path.join(dir, entry.name))
        if (found) return found
      } else if (entry.name === target) {
        return path.relative(VAULT, path.join(dir, entry.name)).replace(/\\/g, '/')
      }
    }
    return null
  }

  return search(VAULT)
}

// ---------------------------------------------------------------------------
// Markdown preprocessing (Obsidian -> MDX)
// ---------------------------------------------------------------------------

export function preprocessMarkdown(
  content: string,
  opts?: { noteRelativePath?: string },
): string {
  const noteDir = opts?.noteRelativePath
    ? path.dirname(path.join(VAULT, opts.noteRelativePath))
    : VAULT

  // <url> autolinks
  content = content.replace(/<(https?:\/\/[^>]+)>/g, '[$1]($1)')

  // ![[image.png|width]]
  content = content.replace(/!\[\[([^\]|]+)\|(\d+)\]\]/g, (_, target, w) => {
    const resolved = resolveAttachment(target.trim(), noteDir)
    if (!resolved) return ''
    return `<img src="${vaultMediaUrl(resolved)}" alt="${target.trim()}" width="${w}" />`
  })

  // ![[image.png]]
  content = content.replace(/!\[\[([^\]|]+)\]\]/g, (_, target) => {
    const resolved = resolveAttachment(target.trim(), noteDir)
    if (!resolved) return ''
    return `![${target.trim()}](${vaultMediaUrl(resolved)})`
  })

  // [[Page|alias]]
  content = content.replace(/\[\[([^\]|#]+)\|([^\]]+)\]\]/g, (_, target, alias) => {
    return `[${alias}](/${slugify(target.trim())})`
  })

  // [[Page]]
  content = content.replace(/\[\[([^\]|#]+)\]\]/g, (_, target) => {
    return `[${target.trim()}](/${slugify(target.trim())})`
  })

  // ==highlight==
  content = content.replace(/==([^=]+)==/g, '<mark>$1</mark>')

  // LaTeX brace escaping for MDX (MDX interprets {} as JSX expressions)
  content = content.replace(/\$\$[\s\S]*?\$\$/g, m =>
    m.replace(/(?<!\\)\{/g, '\\{').replace(/(?<!\\)\}/g, '\\}'),
  )
  content = content.replace(/(?<!\$)\$(?!\$)[^$\n]+\$(?!\$)/g, m =>
    m.replace(/(?<!\\)\{/g, '\\{').replace(/(?<!\\)\}/g, '\\}'),
  )

  return content
}

export function readVaultMarkdownBody(
  relativePath: string,
): { content: string; relativePath: string } | null {
  const filePath = path.normalize(path.join(VAULT, relativePath))
  const vaultRoot = path.normalize(VAULT + path.sep)
  if (!filePath.startsWith(vaultRoot)) return null
  if (!fs.existsSync(filePath) || !filePath.endsWith('.md')) return null
  const raw = fs.readFileSync(filePath, 'utf8')
  const { content } = matter(raw)
  return { content, relativePath }
}
