import type { GraphData, GraphLink } from '#lib/types.ts'

// Pure transforms over the graph's hierarchy, used by Graph.svelte to build
// whichever view is on screen. Both read the hierarchy straight off the
// links: every link runs parent -> child and CRL ('crl') is the root. It is a
// DAG, not a tree: a note can list extra parents (folders or other notes) in
// its `parents:` frontmatter, and buildGraphData drops any link that would
// close a cycle. A node's first link is always from its own folder. Both take
// fresh node/link objects, never ones the force simulation has already
// mutated (it rewrites link.source/target to nodes).

const ROOT = 'crl'

function parentsOf(links: GraphLink[]): Map<string, string[]> {
  const parents = new Map<string, string[]>()
  for (const l of links) {
    const list = parents.get(l.target)
    if (list) list.push(l.source)
    else parents.set(l.target, [l.source])
  }
  return parents
}

// The contracted view: every page re-parented onto the top-level categories
// above it (the ones directly under CRL), and every category in between
// dropped. What survives under CRL is one node per subtree, carrying that
// top-level category's label, image, and URL. A page with parents in several
// subtrees links to each of them.
export function contract({ nodes, links }: GraphData): GraphData {
  const parents = parentsOf(links)
  // One entry per upward path, so it can repeat; deduplicated below.
  const tops = (id: string): string[] =>
    parents.get(id)!.flatMap((p) => (p === ROOT ? [id] : tops(p)))
  const kept = nodes.filter((n) => n.type !== 'category' || parents.get(n.id)![0] === ROOT)
  return {
    nodes: kept,
    links: kept
      .filter((n) => n.type !== 'root')
      .flatMap((n): GraphLink[] =>
        (n.type === 'category' ? [ROOT] : [...new Set(tops(n.id))]).map((source) => ({
          source,
          target: n.id,
          kind: 'hierarchy',
        }))
      ),
  }
}

// Seed positions as a radial tree. Every node owns an angular wedge; its
// children split that wedge in link order, and each node starts at the
// middle of its wedge on a ring `ringStep * depth` from CRL. Sibling subtrees
// never share angle, so the seed has no crossing links. That matters because
// the force simulation settles into whatever arrangement it starts from and
// never undoes a crossing. Deterministic, so a given view settles the same on
// every load.
//
// Wedges are sized by the square root of a subtree's page (leaf) count, not
// the count itself. Links pull a subtree's pages into a roughly round
// cluster whose radius grows with the square root of its size, so that is
// the angle it really ends up occupying. Sized linearly, a big cluster's
// wedge is far wider than the ball it settles into, and the simulation has
// to shuffle smaller clusters into the gap, which is where crossings form.
//
// Wedges are cut from each node's first link alone (its own folder), which is
// a spanning tree, so a node with several parents is counted once. Depth and
// final angle are then set in topological order, parents before children,
// which the DAG guarantees exists: depth is one past the deepest parent, so
// every link points outward, and a node with several parents starts at their
// mean angle, between them, rather than inside its folder's wedge.
export function seedRadial(data: GraphData, ringStep: number): GraphData {
  const parents = parentsOf(data.links)
  const children = new Map<string, string[]>()
  for (const [child, [first]] of parents) {
    const list = children.get(first)
    if (list) list.push(child)
    else children.set(first, [child])
  }
  const leaves = (id: string): number =>
    children.get(id)?.reduce((sum, c) => sum + leaves(c), 0) ?? 1

  const angle = new Map<string, number>()
  const wedge = (id: string, from: number, to: number) => {
    angle.set(id, (from + to) / 2)
    const kids = children.get(id) ?? []
    const sizes = kids.map((c) => Math.sqrt(leaves(c)))
    const total = sizes.reduce((sum, s) => sum + s, 0)
    let at = from
    kids.forEach((child, i) => {
      const span = ((to - from) * sizes[i]) / total
      wedge(child, at, at + span)
      at += span
    })
  }
  // Full circle, starting from the top.
  wedge(ROOT, -Math.PI / 2, (3 * Math.PI) / 2)

  // Kahn's algorithm: a node is placed once its last parent has been.
  const byId = new Map(data.nodes.map((n) => [n.id, n]))
  const outgoing = new Map<string, string[]>()
  for (const l of data.links) {
    const list = outgoing.get(l.source)
    if (list) list.push(l.target)
    else outgoing.set(l.source, [l.target])
  }
  const waiting = new Map([...parents].map(([id, ps]) => [id, ps.length]))
  byId.get(ROOT)!.depth = 0
  const order = [ROOT]
  for (let i = 0; i < order.length; i++) {
    for (const id of outgoing.get(order[i]) ?? []) {
      const left = waiting.get(id)! - 1
      waiting.set(id, left)
      if (left > 0) continue
      const ps = parents.get(id)!
      const node = byId.get(id)!
      node.depth = 1 + Math.max(...ps.map((p) => byId.get(p)!.depth!))
      if (ps.length > 1) {
        const a = Math.atan2(
          ps.reduce((sum, p) => sum + Math.sin(angle.get(p)!), 0),
          ps.reduce((sum, p) => sum + Math.cos(angle.get(p)!), 0)
        )
        angle.set(id, a)
      }
      node.x = node.depth * ringStep * Math.cos(angle.get(id)!)
      node.y = node.depth * ringStep * Math.sin(angle.get(id)!)
      order.push(id)
    }
  }
  return data
}
