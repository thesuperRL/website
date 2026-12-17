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
import { CATEGORY_IMAGES, ROOT_IMAGE } from '#lib/nodeImages.ts'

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

// A hidden note is left out of the graph and listings but stays reachable by
// URL. Besides an explicit `hide`, a note with an empty body is hidden: there
// is nothing to read yet. `type: link` notes are exempt, since their page
// shows the link card.
export function isHidden(f: VaultFile): boolean {
  const h = f.frontmatter.hide
  if (h === true || h === 'true' || h === 'yes' || h === '1') return true
  return f.content.trim() === '' && f.frontmatter.type !== 'link'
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

function readNote(fullPath: string, folderUrl: string): VaultFile {
  const raw = fs.readFileSync(fullPath, 'utf8')
  const { data: fm, content } = matter(raw)
  const rawName = path.basename(fullPath).replace(/\.md$/, '')
  const slug = slugify(rawName)
  return {
    slug,
    name: rawName,
    url: `${folderUrl}/${slug}`,
    relativePath: path.relative(VAULT, fullPath).replace(/\\/g, '/'),
    title: displayName(fm as Frontmatter, rawName),
    content,
    frontmatter: fm as Frontmatter,
    date: parseDate(fm as Frontmatter, fullPath),
  }
}

// Reads one folder and, recursively, every folder inside it. `trail` is the
// slug path from the vault root to `dir`. Children are sorted so the tree
// (and therefore the graph's seed layout) is the same on every request.
function collectCategory(dir: string, trail: string[]): CategoryInfo {
  const url = '/' + trail.join('/')
  const files: VaultFile[] = []
  const children: CategoryInfo[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    // `images/` holds a folder's attachments (Obsidian's attachment folder), not a category
    if (entry.isDirectory()) {
      if (entry.name !== 'images') children.push(collectCategory(full, [...trail, slugify(entry.name)]))
    } else if (entry.name.endsWith('.md')) files.push(readNote(full, url))
  }
  children.sort((a, b) => a.slug.localeCompare(b.slug))
  return { name: path.basename(dir), slug: trail[trail.length - 1], path: trail, url, files, children }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

// Top-level vault folders, each carrying its subfolders as `children`.
export function getCategories(): CategoryInfo[] {
  if (!fs.existsSync(VAULT)) return []
  return fs.readdirSync(VAULT, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'images')
    .map(e => collectCategory(path.join(VAULT, e.name), [slugify(e.name)]))
    .sort((a, b) => a.slug.localeCompare(b.slug))
}

// Every note in `cat` and in all of its subfolders, hidden ones included.
export function allFiles(cat: CategoryInfo): VaultFile[] {
  return [...cat.files, ...cat.children.flatMap(allFiles)]
}

// A category appears in the graph and in listings only once some visible
// page exists somewhere beneath it. Like a `hide`-ed page, an empty category
// is still reachable by its URL; it is just not advertised.
export function hasVisiblePages(cat: CategoryInfo): boolean {
  return cat.files.some(f => !isHidden(f)) || cat.children.some(hasVisiblePages)
}

// Extra parents a note declares in its `parents:` frontmatter, on top of the
// folder it lives in (which still sets its URL). `[[Note]]` names a note, the
// way an Obsidian link does; a bare entry is a folder path from the vault
// root (`CMU/Courses`), so a folder and a note sharing a name never clash.
// YAML reads an unquoted `[[Note]]` as a nested list, which is a link too.
type ParentRef = { kind: 'note' | 'folder'; key: string }

function parentRefs(f: VaultFile): ParentRef[] {
  const p = f.frontmatter.parents
  return (Array.isArray(p) ? p : [p]).flatMap((item): ParentRef[] => {
    const link = typeof item === 'string' ? item.trim().match(/^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/)?.[1] : undefined
    const targets: string[] = Array.isArray(item)
      ? item.flat(Infinity).filter(s => typeof s === 'string')
      : link ? [link] : []
    if (targets.length) {
      return targets.map(t => ({ kind: 'note', key: t.trim().replace(/\.md$/, '').toLowerCase() }))
    }
    if (typeof item !== 'string' || !item.trim()) return []
    return [{ kind: 'folder', key: item.trim().split('/').filter(Boolean).map(slugify).join('/') }]
  })
}

// Visible notes from other folders that list `cat` in their `parents:`, so
// the folder's listing shows them beside its own notes.
export function adoptedFiles(cat: CategoryInfo): VaultFile[] {
  const key = cat.path.join('/')
  return getCategories()
    .flatMap(allFiles)
    .filter(f => f.url !== `${cat.url}/${f.slug}` && !isHidden(f))
    .filter(f => parentRefs(f).some(r => r.kind === 'folder' && r.key === key))
}

export type ResolvedPath =
  | { kind: 'category'; category: CategoryInfo; parentUrl: string }
  | { kind: 'file'; file: VaultFile; parentUrl: string }

// Maps URL path segments (folder slugs, optionally ending in a note slug) to
// what they name. `parentUrl` is where a "Back" link should go: the enclosing
// folder, or the graph at `/graph` for a top-level category.
export function resolvePath(segments: string[]): ResolvedPath | null {
  let level = getCategories()
  let current: CategoryInfo | null = null
  for (let i = 0; i < segments.length; i++) {
    const next = level.find(c => c.slug === segments[i])
    if (next) {
      current = next
      level = next.children
      continue
    }
    // Not a folder: only the last segment may name a note in the current one.
    if (!current || i !== segments.length - 1) return null
    const file = current.files.find(f => f.slug === segments[i])
    return file ? { kind: 'file', file, parentUrl: current.url } : null
  }
  if (!current) return null
  const parentUrl = current.path.length > 1 ? '/' + current.path.slice(0, -1).join('/') : '/graph'
  return { kind: 'category', category: current, parentUrl }
}

// ---------------------------------------------------------------------------
// Graph
// ---------------------------------------------------------------------------


// The hierarchy as graph data: one node per shown category and visible page,
// and a parent -> child link for each. No positions: Graph.svelte seeds and
// lays out whichever view is on screen (full tree or contracted), so layout
// lives in one place, next to the forces. Child order (subfolders first, then
// notes) is the order the client's radial seed spreads them in. The folder
// tree comes first and `parents:` links after it, so every node's first link
// is from its own folder.
export function buildGraphData(categories: CategoryInfo[]): GraphData {
  const nodes: GraphNode[] = []
  const links: GraphLink[] = []

  // Constraint 4: only CRL is anchored.
  nodes.push({
    id: 'crl', name: 'CRL', type: 'root', val: 20, fx: 0, fy: 0,
    image: nodeImageUrl(ROOT_IMAGE, VAULT),
  })

  const folderIds = new Map<string, string>()
  const notes: { file: VaultFile; id: string }[] = []
  // Adds `cat` linked to `parentId`, then everything beneath it. Empty
  // categories are skipped at every level.
  function addCategory(cat: CategoryInfo, parentId: string) {
    const id = `cat-${cat.url}`
    folderIds.set(cat.path.join('/'), id)
    nodes.push({
      id, name: cat.name, type: 'category', val: 10, url: cat.url,
      image: nodeImageUrl(CATEGORY_IMAGES[cat.path.join('/')], VAULT),
    })
    links.push({ source: parentId, target: id, kind: 'hierarchy' })

    for (const sub of cat.children.filter(hasVisiblePages)) addCategory(sub, id)
    for (const file of cat.files.filter(f => !isHidden(f))) {
      const fileId = `file-${file.url}`
      nodes.push({
        id: fileId, name: file.title, type: 'page', val: 5, url: file.url,
        image: nodeImageUrl(
          file.frontmatter.image,
          path.dirname(path.join(VAULT, file.relativePath)),
        ),
      })
      links.push({ source: id, target: fileId, kind: 'hierarchy' })
      notes.push({ file, id: fileId })
    }
  }

  // getCategories already sorts top-level categories.
  for (const cat of categories.filter(hasVisiblePages)) addCategory(cat, 'crl')

  // Extra parents. Notes can parent notes, so a link could close a cycle (A
  // lists B, B lists A). One that would is dropped, which keeps the hierarchy
  // a DAG and so guarantees the topological order the client seeds in.
  // Links are tried in tree order, so the same one is dropped every request.
  // A parent that is hidden or missing is skipped; the folder link remains.
  const children = new Map<string, string[]>()
  for (const l of links) children.set(l.source, [...(children.get(l.source) ?? []), l.target])
  // Whether `to` is `from` or lies somewhere beneath it.
  const reaches = (from: string, to: string) => {
    const stack = [from]
    const seen = new Set<string>()
    while (stack.length) {
      const cur = stack.pop()!
      if (cur === to) return true
      if (!seen.has(cur)) {
        seen.add(cur)
        stack.push(...(children.get(cur) ?? []))
      }
    }
    return false
  }
  for (const { file, id } of notes) {
    for (const ref of parentRefs(file)) {
      // A link target is a note's file name or, to disambiguate, its vault path.
      const parent =
        ref.kind === 'folder'
          ? folderIds.get(ref.key)
          : notes.find(n =>
              ref.key === n.file.name.toLowerCase() ||
              ref.key === n.file.relativePath.replace(/\.md$/, '').toLowerCase()
            )?.id
      if (!parent || reaches(id, parent) || children.get(parent)?.includes(id)) continue
      links.push({ source: parent, target: id, kind: 'hierarchy' })
      children.set(parent, [...(children.get(parent) ?? []), id])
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

// Turns a node image setting into a URL the browser can load, or undefined.
// A value starting with `/` or `http` is already a URL (files in static/ live
// at the site root). Anything else names a vault attachment and is found the
// same way as an embed, so `image: tartan.png` and Obsidian's own
// `image: "[[tartan.png]]"` both work. Unresolvable names yield undefined, so
// the node falls back to a flat fill instead of a broken image.
function nodeImageUrl(value: unknown, noteDir: string): string | undefined {
  if (typeof value !== 'string') return undefined
  const v = value.trim().replace(/^!?\[\[([^\]|]+)(\|[^\]]*)?\]\]$/, '$1').trim()
  if (!v) return undefined
  if (v.startsWith('/') || /^https?:\/\//.test(v)) return v
  const resolved = resolveAttachment(v, noteDir)
  return resolved ? vaultMediaUrl(resolved) : undefined
}

function resolveAttachment(target: string, noteDir: string): string | null {
  // Where Obsidian and scripts/vault-images.ts put a note's images.
  const inImages = path.join(noteDir, 'images', target)
  if (fs.existsSync(inImages)) return path.relative(VAULT, inImages).replace(/\\/g, '/')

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
