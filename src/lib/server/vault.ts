import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import type {
  Frontmatter,
  VaultFile,
  CategoryInfo,
  GraphNode,
  GraphLink,
  GraphData,
} from '#lib/types.ts'

const VAULT = path.join(process.cwd(), 'website-slash-blog')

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

export function isHidden(fm: Frontmatter): boolean {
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

  // Seed positions only. The layout itself is settled by the d3 simulation in
  // Graph.svelte, so these just need to drop each node in a sane neighbourhood
  // and be deterministic, which keeps the settled layout stable across loads.
  const CAT_SEED_RADIUS = 200
  const PAGE_SEED_RADIUS = 140

  // Constraint 4: only CRL is anchored.
  nodes.push({ id: 'crl', name: 'CRL', type: 'root', val: 20, fx: 0, fy: 0 })

  // Sort alphabetically for a deterministic, stable layout on every build.
  const sorted = [...categories].sort((a, b) => a.slug.localeCompare(b.slug))

  for (let ci = 0; ci < sorted.length; ci++) {
    const cat = sorted[ci]
    const catId = `cat-${cat.slug}`
    // Spread categories evenly around CRL, starting from the top.
    const catAngle = (ci / sorted.length) * 2 * Math.PI - Math.PI / 2
    const catPos = {
      x: Math.round(CAT_SEED_RADIUS * Math.cos(catAngle)),
      y: Math.round(CAT_SEED_RADIUS * Math.sin(catAngle)),
    }

    nodes.push({
      id: catId, name: cat.name, type: 'category', val: 10, slug: cat.slug,
      x: catPos.x, y: catPos.y,
    })
    links.push({ source: 'crl', target: catId, kind: 'hierarchy' })

    const visible = cat.files.filter(f => !isHidden(f.frontmatter))
    for (let fi = 0; fi < visible.length; fi++) {
      const file = visible[fi]
      const fileId = `file-${cat.slug}-${file.slug}`
      // Ring the pages around their category, first one pointing away from
      // CRL so the cluster opens outward rather than back through the centre.
      const pageAngle = catAngle + (fi / visible.length) * 2 * Math.PI
      const pagePos = {
        x: Math.round(catPos.x + PAGE_SEED_RADIUS * Math.cos(pageAngle)),
        y: Math.round(catPos.y + PAGE_SEED_RADIUS * Math.sin(pageAngle)),
      }
      nodes.push({
        id: fileId, name: file.title, type: 'page', val: 5,
        slug: file.slug, category: cat.slug,
        x: pagePos.x, y: pagePos.y,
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
// Markdown preprocessing (Obsidian -> HTML pipeline input)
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
