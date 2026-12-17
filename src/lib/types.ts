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
