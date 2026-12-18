// ---------------------------------------------------------------------------
// Shared vault + graph types. No imports, so this module is safe on the client.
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
  link?: string
  image?: string
  // Extra parents beyond the note's own folder: `[[Note]]` or a folder path
  // like `CMU/Courses`. Parsed in vault.ts.
  parents?: unknown
  [key: string]: unknown
}

export interface VaultFile {
  slug: string
  name: string
  // Site path of the note: its folders' slugs, then its own, e.g.
  // '/research/paper-notes/gaussian-splatting'.
  url: string
  relativePath: string
  title: string
  content: string
  frontmatter: Frontmatter
  date: string | null
}

// One vault folder. Folders nest, so categories form a tree: `files` are the
// notes directly in this folder and `children` its subfolders.
export interface CategoryInfo {
  name: string
  slug: string
  // Slug of every folder from the vault root down to this one.
  path: string[]
  url: string
  files: VaultFile[]
  children: CategoryInfo[]
}

export interface GraphNode {
  id: string
  name: string
  type: 'root' | 'category' | 'page'
  // Where clicking the node goes. The root has none; it always opens /about.
  url?: string
  // Links between this node and CRL in the view on screen. Set by the
  // client's radial seed, read by the force that keeps each depth on its ring.
  depth?: number
  val?: number
  fx?: number
  fy?: number
  x?: number
  y?: number
  vx?: number
  vy?: number
  // URL painted inside the node's circle, already resolved server-side.
  image?: string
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

// Visitor-built nodes (spaceships on /graph), stored in Postgres (db.ts).
export interface GuestNode {
  id: string // UUID, generated server-side
  name: string // display label, max 60 chars
  type: 'category' | 'page'
  text: string | null // sanitized HTML rendered from markdown; null for category nodes
  author: string | null // optional builder name, max 40 chars; always rendered as plain text
  created_at: string // ISO-8601
}

// Stored guest -> parent. Graph links run parent -> child, so the client
// flips it to parent -> guest when merging into the vault graph.
export interface GuestLink {
  source: string // guest node id
  target: string // vault category node id, e.g. 'cat-/arknights', or 'crl' (guest categories only)
}

export interface GuestGraph {
  nodes: GuestNode[]
  links: GuestLink[]
}
