/**
 * vault.ts — reads the Obsidian vault at `website-slash-blog/` and exposes
 * typed helpers consumed by Next.js server components and static params.
 */

import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const VAULT_PATH = path.join(process.cwd(), 'website-slash-blog')
const IGNORED_DIRS  = new Set(['.obsidian', '.trash', 'node_modules'])
const IGNORED_FILES = new Set(['.DS_Store'])

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface VaultFrontmatter {
  title?:       string
  /**
   * Short label shown on the graph node instead of the full title.
   * Set this in Obsidian frontmatter when the title is too long for the graph.
   * Example:  alias: "Short Name"
   */
  alias?:       string
  /**
   * Obsidian's standard aliases array — the first entry is used as the graph
   * label when `alias` is not set.
   * Example:  aliases: [Short Name, Another Name]
   */
  aliases?:     string[]
  created?:     string | Date
  date?:        string | Date
  tags?:        string[]
  description?: string
  /**
   * When true, the file is omitted from the home-page graph (still routable).
   * Example:  hide: true
   */
  hide?:       boolean | string
  [key: string]: unknown
}

export interface VaultFile {
  slug:         string   // URL-safe version of the filename
  rawFilename:  string   // original filename without .md
  category:     string | null  // null = vault-root file
  /** Path to the .md file relative to the vault root (POSIX slashes). */
  relativePath: string
  title:        string
  /** Short label for the graph node (alias → aliases[0] → title). */
  graphLabel:   string
  content:      string   // raw markdown body (after frontmatter)
  frontmatter:  VaultFrontmatter
  created:      string | null  // ISO date string YYYY-MM-DD
}

export interface CategoryInfo {
  name:  string   // original folder name
  slug:  string   // URL-safe folder name
  files: VaultFile[]
}

// Graph data types (also used client-side, so no fs imports here)
export interface GraphNode {
  id:       string
  name:     string
  type:     'root' | 'category' | 'page'
  slug?:    string
  category?: string | null
  val?:     number
  /** Drawn circle radius in graph coords (set client-side). */
  visualR?:    number
  /** Collision radius for d3-force (set client-side from label layout). */
  collisionR?: number
  // Pinned position (d3-force)
  fx?:      number
  fy?:      number
  // Populated by d3 simulation at runtime
  x?:       number
  y?:       number
  vx?:      number
  vy?:      number
}

export interface GraphLink {
  source: string
  target: string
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

function dateToString(value: string | Date | undefined): string | null {
  if (!value) return null
  if (value instanceof Date) return value.toISOString().split('T')[0]
  // Already a string — strip any time component
  return String(value).split('T')[0]
}

function getCreatedDate(fm: VaultFrontmatter, filePath: string): string | null {
  const fromFm = dateToString(fm.created) ?? dateToString(fm.date)
  if (fromFm) return fromFm
  try {
    const stats = fs.statSync(filePath)
    return stats.birthtime.toISOString().split('T')[0]
  } catch {
    return null
  }
}

function parseFile(filePath: string, categorySlug: string | null): VaultFile {
  const rawFilename = path.basename(filePath, '.md')
  const slug = slugify(rawFilename)

  let raw = ''
  try { raw = fs.readFileSync(filePath, 'utf-8') } catch { /* empty file */ }

  const { data, content } = matter(raw)
  const fm = data as VaultFrontmatter

  const title = (typeof fm.title === 'string' && fm.title) ? fm.title : rawFilename

  // Graph label priority: alias (string) → aliases[0] (array) → title
  const graphLabel: string =
    (typeof fm.alias === 'string' && fm.alias.trim())
      ? fm.alias.trim()
      : (Array.isArray(fm.aliases) && typeof fm.aliases[0] === 'string' && fm.aliases[0].trim())
        ? fm.aliases[0].trim()
        : title

  return {
    slug,
    rawFilename,
    category: categorySlug,
    relativePath: path.relative(VAULT_PATH, filePath).split(path.sep).join('/'),
    title,
    graphLabel,
    content,
    frontmatter: fm,
    created:  getCreatedDate(fm, filePath),
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Recursively find all .md files within a directory tree. */
function collectMdFiles(dirPath: string, categorySlug: string): VaultFile[] {
  const files: VaultFile[] = []
  
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name) || IGNORED_FILES.has(entry.name)) continue
    
    const fullPath = path.join(dirPath, entry.name)
    
    if (entry.isDirectory()) {
      files.push(...collectMdFiles(fullPath, categorySlug))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(parseFile(fullPath, categorySlug))
    }
  }
  
  return files
}

/** All sub-folders of the vault, each with their contained .md files. */
export function getCategories(): CategoryInfo[] {
  if (!fs.existsSync(VAULT_PATH)) return []

  const categories: CategoryInfo[] = []

  for (const entry of fs.readdirSync(VAULT_PATH, { withFileTypes: true })) {
    if (!entry.isDirectory())              continue
    if (IGNORED_DIRS.has(entry.name))     continue

    const catPath = path.join(VAULT_PATH, entry.name)
    const catSlug = slugify(entry.name)
    const files = collectMdFiles(catPath, catSlug)

    categories.push({ name: entry.name, slug: catSlug, files })
  }

  return categories
}

/** All .md files directly inside the vault root (not in any sub-folder). */
export function getRootFiles(): VaultFile[] {
  if (!fs.existsSync(VAULT_PATH)) return []

  return fs.readdirSync(VAULT_PATH, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md') && !IGNORED_FILES.has(e.name))
    .map(e => parseFile(path.join(VAULT_PATH, e.name), null))
}

/** Look up a specific file by its category slug + file slug. */
export function getFile(categorySlug: string, fileSlug: string): VaultFile | null {
  const categories = getCategories()
  const cat = categories.find(c => c.slug === categorySlug)
  return cat?.files.find(f => f.slug === fileSlug) ?? null
}

/** Look up a root-level vault file by its slug. */
export function getRootFile(slug: string): VaultFile | null {
  return getRootFiles().find(f => f.slug === slug) ?? null
}

/** Read markdown body from a vault-relative path (for embedded notes). */
export function readVaultMarkdownBody(
  relativePath: string,
): { content: string; relativePath: string } | null {
  const normalized = relativePath.split('/').join(path.sep)
  const fullPath = path.normalize(path.join(VAULT_PATH, normalized))
  const vaultRoot = path.normalize(VAULT_PATH + path.sep)

  if (fullPath !== path.normalize(VAULT_PATH) && !fullPath.startsWith(vaultRoot)) {
    return null
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return null
  }
  if (!fullPath.endsWith('.md')) return null

  let raw = ''
  try { raw = fs.readFileSync(fullPath, 'utf-8') } catch { return null }

  const { content } = matter(raw)
  const vaultRelative = path.relative(VAULT_PATH, fullPath).split(path.sep).join('/')
  return { content, relativePath: vaultRelative }
}

// ---------------------------------------------------------------------------
// Graph builder
// ---------------------------------------------------------------------------

/** True when frontmatter marks a note as hidden from the graph. */
function isHiddenFromGraph(fm: VaultFrontmatter): boolean {
  const hide = fm.hide
  if (hide === true) return true
  if (typeof hide === 'string') {
    const v = hide.trim().toLowerCase()
    return v === 'true' || v === 'yes' || v === '1'
  }
  return false
}

/** Whether a vault note should appear as a page node on the home graph. */
export function shouldShowOnGraph(file: VaultFile): boolean {
  if (!file.content.trim()) return false
  if (isHiddenFromGraph(file.frontmatter)) return false
  return true
}

/**
 * Converts the vault structure into a force-graph-compatible node/link dataset.
 *
 * Graph topology:
 *   Ryan Li  ──►  category nodes  ──►  page nodes (within category)
 *   Ryan Li  ──►  root page nodes (vault-root .md files other than Ryan Li.md)
 */
export function buildGraphData(
  categories: CategoryInfo[],
  rootFiles:  VaultFile[],
): GraphData {
  const nodes: GraphNode[] = []
  const links: GraphLink[] = []

  // Central root node — pinned at force-simulation origin
  nodes.push({
    id:   'ryan-li',
    name: 'Ryan Li',
    type: 'root',
    val:  20,
    fx:   0,
    fy:   0,
  })

  // Root-level pages (other than Ryan Li.md)
  for (const file of rootFiles) {
    if (file.slug === 'ryan-li') continue
    if (!shouldShowOnGraph(file)) continue
    const id = `root-${file.slug}`
    nodes.push({ id, name: file.graphLabel, type: 'page', slug: file.slug, category: null, val: 6 })
    links.push({ source: 'ryan-li', target: id })
  }

  // Category nodes + their child pages
  for (const cat of categories) {
    const catId = `cat-${cat.slug}`
    nodes.push({ id: catId, name: cat.name, type: 'category', slug: cat.slug, val: 12 })
    links.push({ source: 'ryan-li', target: catId })

    for (const file of cat.files) {
      if (!shouldShowOnGraph(file)) continue

      const fileId = `file-${cat.slug}-${file.slug}`
      nodes.push({
        id:       fileId,
        name:     file.graphLabel,   // short alias shown on graph node
        type:     'page',
        slug:     file.slug,
        category: cat.slug,
        val:      5,
      })
      links.push({ source: catId, target: fileId })
    }
  }

  return { nodes, links }
}

// ---------------------------------------------------------------------------
// Markdown pre-processor (Obsidian → standard MD)
// ---------------------------------------------------------------------------

/** Public URL for a vault file (images, etc.) served by `/vault-media/[...path]`. */
export function vaultMediaUrl(vaultRelativePath: string): string {
  return '/vault-media/' + vaultRelativePath.split('/').map(encodeURIComponent).join('/')
}

function isPathInsideVault(candidate: string): boolean {
  const normalized = path.normalize(candidate)
  const vaultRoot = path.normalize(VAULT_PATH + path.sep)
  return normalized === path.normalize(VAULT_PATH) || normalized.startsWith(vaultRoot)
}

function findVaultFileByBasename(dir: string, basename: string): string | null {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name) || IGNORED_FILES.has(entry.name)) continue

    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findVaultFileByBasename(fullPath, basename)
      if (found) return found
    } else if (entry.isFile() && entry.name === basename) {
      return path.relative(VAULT_PATH, fullPath).split(path.sep).join('/')
    }
  }
  return null
}

/** Resolve an Obsidian attachment/embed target to a vault-relative file path. */
export function resolveVaultAttachment(
  target: string,
  noteRelativePath: string,
): string | null {
  const trimmed = target.trim()
  if (!trimmed) return null

  const noteDir = path.dirname(noteRelativePath)
  const candidates = [
    path.join(noteDir, trimmed),
    trimmed,
  ]

  for (const rel of candidates) {
    const fullPath = path.join(VAULT_PATH, rel)
    if (!isPathInsideVault(fullPath)) continue
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      return path.relative(VAULT_PATH, fullPath).split(path.sep).join('/')
    }
  }

  return findVaultFileByBasename(VAULT_PATH, path.basename(trimmed))
}

function imageEmbedToMarkdown(
  target: string,
  size: string | undefined,
  noteRelativePath: string | undefined,
): string {
  if (!noteRelativePath) return ''

  const resolved = resolveVaultAttachment(target, noteRelativePath)
  if (!resolved) return ''

  const url = vaultMediaUrl(resolved)
  const alt = path.basename(target, path.extname(target))
  const width = size?.trim()

  if (width && /^\d+$/.test(width)) {
    return `<img src="${url}" alt="${alt}" width="${width}" />`
  }

  return `![${alt}](${url})`
}

/** Escape `{`/`}` inside a LaTeX segment so MDX does not treat them as JSX. */
function escapeMdxBracesInMath(math: string): string {
  return math.replace(/(?<!\\)\{/g, '\\{').replace(/(?<!\\)\}/g, '\\}')
}

/**
 * Converts Obsidian-specific syntax to standard Markdown so MDX Remote
 * can render it without parse errors.
 */
export function preprocessMarkdown(
  content: string,
  options?: { noteRelativePath?: string },
): string {
  const noteRelativePath = options?.noteRelativePath

  return content
    // <https://url> → [https://url](https://url) (autolinks that MDX treats as HTML tags)
    .replace(/<(https?:\/\/[^\s>]+)>/g, '[$1]($1)')
    // ![[image.png|602]] → markdown/HTML image
    .replace(/!\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, size?: string) =>
      imageEmbedToMarkdown(target, size, noteRelativePath),
    )
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, alias?: string) => {
      const display = alias?.trim() ?? target.trim()
      const slug = slugify(target.trim())
      return `[${display}](/${slug})`
    })
    // ==highlight== → <mark>highlight</mark>
    .replace(/==([^=]+)==/g, '<mark>$1</mark>')
    // $$…$$ and $…$ — escape braces in LaTeX (e.g. $d_{model}$) before MDX parse
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, math: string) => '$$' + escapeMdxBracesInMath(math) + '$$')
    .replace(/\$([^$\n]+?)\$/g, (_, math: string) => '$' + escapeMdxBracesInMath(math) + '$')
}
