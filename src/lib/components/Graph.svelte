<script module lang="ts">
  import type { GraphNode } from '#lib/types.ts'

  // -------------------------------------------------------------------------
  // Visual constants
  // -------------------------------------------------------------------------

  const BG = '#0d0b1e'

  // The four knobs Obsidian's graph view exposes, same meaning and roughly the
  // same useful range. Everything about the layout is tuned from here.
  //   CENTER_FORCE  0..1   pull of every node toward the origin
  //   REPEL_FORCE   0..20  how hard nodes push each other apart
  //   LINK_FORCE    0..1   stiffness of each link's spring
  //   LINK_DISTANCE        rest length of that spring, in world units
  // CRL itself is pinned at the origin (fx/fy from the vault data), which is
  // the one thing Obsidian does not do: it is what keeps the view centred.
  const CENTER_FORCE = 0.5
  const REPEL_FORCE = 12
  const LINK_FORCE = 1
  const LINK_DISTANCE = 140

  // d3 scale factors that turn the slider values above into force strengths.
  const REPEL_SCALE = 30
  const CENTER_SCALE = 0.1

  const NODE_COLOR: Record<GraphNode['type'], string> = {
    root: '#ffffff',
    category: '#7c4dff',
    page: '#94a3b8'
  }

  const LABEL_COLOR: Record<GraphNode['type'], string> = {
    root: '#0d0b1e',
    category: '#e2e8f0',
    page: '#94a3b8'
  }

  function nodeR(type: GraphNode['type']): number {
    if (type === 'root') return 23
    if (type === 'category') return 13
    return 7
  }

  // Font the painter uses for node labels, at scale 1.
  const LABEL_FONT = '10px Inter, sans-serif'

  // Labels are truncated, so the drawn string is what collision has to reason
  // about, not the full title.
  function labelFor(n: GraphNode): string {
    return n.name.length > 22 ? n.name.slice(0, 20) + '\u2026' : n.name
  }

  // Half the drawn width of a label, in world units at scale 1. Measured once
  // per distinct string on a throwaway 2D context; the canvas is created
  // lazily because this module is also evaluated during SSR.
  let measureCtx: CanvasRenderingContext2D | null = null
  const labelHalfWidths = new Map<string, number>()
  function labelHalfWidth(label: string): number {
    const cached = labelHalfWidths.get(label)
    if (cached !== undefined) return cached
    measureCtx ??= document.createElement('canvas').getContext('2d')
    if (!measureCtx) return 0
    measureCtx.font = LABEL_FONT
    const half = measureCtx.measureText(label).width / 2
    labelHalfWidths.set(label, half)
    return half
  }

  // -------------------------------------------------------------------------
  // Canvas node painter
  // -------------------------------------------------------------------------

  function paintNode(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    const x = n.x ?? 0
    const y = n.y ?? 0
    if (!isFinite(x) || !isFinite(y)) return
    if (n.type === 'root') {
      const r = nodeR('root')
      // Glow
      const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5)
      grd.addColorStop(0, 'rgba(124,77,255,0.35)')
      grd.addColorStop(1, 'rgba(124,77,255,0)')
      ctx.beginPath()
      ctx.arc(x, y, r * 2.5, 0, 2 * Math.PI)
      ctx.fillStyle = grd
      ctx.fill()
      // Circle
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      // Label
      ctx.font = `bold ${Math.round(r * 0.5)}px Inter, sans-serif`
      ctx.fillStyle = '#0d0b1e'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('CRL', x, y)
      return
    }
    const r = nodeR(n.type)

    // Main circle
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fillStyle = NODE_COLOR[n.type]
    ctx.fill()

    // Label
    const fontSize = Math.max(3, 10 / scale)
    ctx.font = `${fontSize}px Inter, sans-serif`
    ctx.textAlign = 'center'
    const label = labelFor(n)
    ctx.fillStyle = LABEL_COLOR[n.type]
    ctx.textBaseline = 'top'
    ctx.fillText(label, x, y + r + 2)
  }

  // Slightly enlarged hit area so small nodes are easy to click.
  function paintHitArea(n: GraphNode, color: string, ctx: CanvasRenderingContext2D) {
    const x = n.x ?? 0
    const y = n.y ?? 0
    if (!isFinite(x) || !isFinite(y)) return
    if (n.type === 'root') {
      ctx.beginPath()
      ctx.arc(x, y, nodeR('root') + 6, 0, 2 * Math.PI)
      ctx.fillStyle = color
      ctx.fill()
      return
    }
    ctx.beginPath()
    ctx.arc(x, y, nodeR(n.type) + 6, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
</script>

<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { forceCollide, forceManyBody, forceX, forceY } from 'd3-force'
  import type ForceGraph from 'force-graph'
  import type { GraphData, GraphLink } from '#lib/types.ts'

  // The subset of d3's forceLink we drive. Typed locally rather than pulled
  // from d3-force so the generics don't have to be reconciled with
  // force-graph's own `ForceFn` declaration.
  interface LinkForce {
    links(): unknown[]
    distance(distance: number): LinkForce
    strength(strength: number): LinkForce
  }

  let { nodes, links }: GraphData = $props()

  let host: HTMLDivElement
  let graph: ForceGraph<GraphNode, GraphLink> | null = null
  // Prevent double-configuration across onEngineTick + timeout retries.
  let configured = false
  let timers: ReturnType<typeof setTimeout>[] = []
  let w = $state(0)
  let h = $state(0)

  // Collision radius. A plain circle around the dot is not enough: the label
  // is drawn centred underneath, so what actually collides is a box roughly
  // one label wide. Sizing the circle to the label's half-width separates
  // neighbours horizontally, which is the direction labels overlap in, and
  // costs far less spread than raising the radius for every node uniformly.
  // The root draws its label inside the circle, so it only needs the dot.
  const collideR = (n: GraphNode) =>
    n.type === 'root'
      ? nodeR('root') + 8
      : Math.max(nodeR(n.type) + 8, labelHalfWidth(labelFor(n)) + 4)

  // Configure the d3 forces. Must run after force-graph has called
  // forceLink.initialize() so link.source/target are node objects, not strings.
  // The first engine tick guarantees that; the timeouts are a belt-and-braces
  // fallback carried over from the React version.
  function configure() {
    const g = graph
    if (!g || configured) return
    const link = g.d3Force('link') as LinkForce | undefined
    // If links haven't been resolved yet, bail and let the retry handle it.
    if (!link || link.links().length === 0) return

    configured = true

    // Obsidian's layout is three forces: link springs at one uniform rest
    // length, all-pairs repulsion, and a pull toward the centre. No per-node
    // distance targets, which is why its graphs look organic rather than
    // ringed.
    link.distance(LINK_DISTANCE).strength(LINK_FORCE)
    g.d3Force(
      'charge',
      forceManyBody<GraphNode>()
        .strength(-REPEL_FORCE * REPEL_SCALE)
        .distanceMin(1)
    )
    // forceCenter translates the whole graph so its centre of mass lands on
    // the origin, which would fight CRL's pin. forceX/forceY pull each node
    // toward the origin independently, so the pinned root stays the anchor
    // everything settles around.
    const centring = CENTER_FORCE * CENTER_SCALE
    g.d3Force('center', null)
    g.d3Force('x', forceX<GraphNode>(0).strength(centring))
    g.d3Force('y', forceY<GraphNode>(0).strength(centring))
    g.d3Force('collide', forceCollide<GraphNode>(collideR).strength(1).iterations(4))
    // Restart so the new forces take effect immediately.
    g.d3ReheatSimulation()
  }

  function handleNodeClick(n: GraphNode) {
    if (n.type === 'root') goto('/about')
    else if (n.type === 'category' && n.slug) goto(`/${n.slug}`)
    else if (n.type === 'page' && n.category && n.slug) goto(`/${n.category}/${n.slug}`)
  }

  onMount(async () => {
    // Dynamic import keeps the canvas library out of the server render: it is
    // the analog of next/dynamic with { ssr: false }.
    const { default: ForceGraphCtor } = await import('force-graph')
    const g = new ForceGraphCtor<GraphNode, GraphLink>(host)
    graph = g

    g.width(window.innerWidth)
      .height(window.innerHeight)
      .backgroundColor(BG)
      .nodeRelSize(1)
      .nodeCanvasObjectMode(() => 'replace')
      .nodeCanvasObject(paintNode)
      .nodePointerAreaPaint(paintHitArea)
      .linkColor((l) => (l.kind === 'wikilink' ? 'rgba(124,77,255,0.55)' : 'rgba(100,100,140,0.3)'))
      .linkWidth((l) => (l.kind === 'wikilink' ? 1.5 : 1))
      .cooldownTicks(300)
      .d3VelocityDecay(0.4)
      .enableNodeDrag(true)
      .onNodeClick(handleNodeClick)
      // Clear fx/fy on release so the simulation resumes for that node.
      // Root is always anchored via fx:0/fy:0 from vault data; skip it.
      .onNodeDragEnd((n) => {
        if (n.type !== 'root') {
          n.fx = undefined
          n.fy = undefined
        }
      })
      .onEngineTick(configure)
      // No onEngineStop camera work: force-graph already picks a one-time zoom
      // of 4 / cbrt(nodeCount) and leaves it alone once the user scrolls, and
      // CRL is pinned at world (0,0), which is the canvas centre. Re-zooming
      // here made the view jump a second after the layout settled.
      // graphData last: no tick can fire before onEngineTick is registered.
      .graphData({ nodes, links })

    timers = [50, 150, 400].map((ms) => setTimeout(configure, ms))
  })

  // Not returned from onMount: Svelte 5 only honours a synchronous return.
  onDestroy(() => {
    timers.forEach(clearTimeout)
    graph?._destructor()
  })

  $effect(() => {
    // `w`/`h` are read before `graph` on purpose: `graph` is not reactive, so a
    // leading `graph &&` would short-circuit on the first run (before onMount's
    // dynamic import resolves) and the effect would register no dependencies.
    // The truthiness guard also skips the zero values present during SSR.
    if (w && h) graph?.width(w).height(h)
  })
</script>

<svelte:window bind:innerWidth={w} bind:innerHeight={h} />

<div bind:this={host} class="w-screen h-screen overflow-hidden"></div>
