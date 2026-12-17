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
  const REPEL_FORCE = 8
  const LINK_FORCE = 1
  const LINK_DISTANCE = 100

  // One knob Obsidian lacks, for a tree rooted at CRL:
  //   DEPTH_FORCE   0..1   pull of each *category* toward the ring
  //                        `depth * LINK_DISTANCE` from CRL
  // Centring pulls every node equally, so a heavy sub-category (one with many
  // pages) gets hauled toward CRL past its own lighter parent and the tree
  // reads inside out. A soft pull to each depth's ring keeps parent
  // categories inside their children. Pages are left out on purpose: a
  // category's pages should ball up around it, and ringing them around CRL
  // instead spreads a big cluster across its neighbours' sectors.
  // Measured trade-off (dev handle, real and synthetic trees, both views):
  // up to 0.15 the graphs had no crossing links; from 0.2 the real full view
  // gained one, as the ring held a parent on the line a child's page wanted.
  // Crossings matter more than strict ordering, so this sits below that.
  const DEPTH_FORCE = 0.1

  // CRL pushes this many times harder than any other node. Pages ball up all
  // the way round their category, so a cluster near CRL wraps its near side
  // behind it and links run straight through CRL's glow. Measured with the
  // dev handle: at 1x the closest link not attached to CRL passed 23 units
  // from its centre (inside the disc); 6x was the smallest multiplier that
  // kept every link outside the glow, with no crossings in either view. The
  // glow is now a constant 80px on screen (ROOT_SCREEN_R * 2.5); at the
  // default zoom the closest such link sits 113px (contracted) and 181px
  // (full) from CRL's centre. Higher clears further but spreads the graph.
  const ROOT_REPEL = 6

  // d3 scale factors that turn the slider values above into force strengths.
  const REPEL_SCALE = 30
  const CENTER_SCALE = 0.1

  // Length of the load-time animation where nodes fly out of CRL.
  const FLY_OUT_MS = 700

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

  // CrlNode on /home is a 64px (w-16) disc lettered at 14px (text-sm). The
  // graph's CRL is painted at those screen sizes at every zoom by dividing by
  // the canvas scale, so it looks identical on both pages. nodeR('root') only
  // sizes its collision radius now.
  const ROOT_SCREEN_R = 32
  const ROOT_SCREEN_FONT = 14

  function nodeR(type: GraphNode['type']): number {
    if (type === 'root') return 23
    if (type === 'category') return 16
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
  // Node images
  // -------------------------------------------------------------------------

  // One decoded image per distinct URL, shared by every node that uses it.
  // Filled from onMount (browser only); URLs are already resolved server-side.
  const images = new Map<string, HTMLImageElement>()

  // Paint the image for `url` into the circle (x, y, r), centre-cropped to a
  // square so it covers the circle like CSS `object-fit: cover`. Returns false
  // while the image is still loading or failed to decode, so the caller can
  // fall back to the flat fill.
  function paintImage(
    ctx: CanvasRenderingContext2D,
    url: string,
    x: number,
    y: number,
    r: number
  ): boolean {
    const img = images.get(url)
    if (!img || !img.complete || img.naturalWidth === 0) return false
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const sx = (img.naturalWidth - side) / 2
    const sy = (img.naturalHeight - side) / 2
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.clip()
    ctx.drawImage(img, sx, sy, side, side, x - r, y - r, 2 * r, 2 * r)
    ctx.restore()
    return true
  }

  // Thin ring in the node's own colour around an image, so an image-filled
  // node still reads as a category, page, or root at a glance.
  function paintRing(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    r: number,
    scale: number
  ) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5 / scale
    ctx.stroke()
  }

  // -------------------------------------------------------------------------
  // Canvas node painter
  // -------------------------------------------------------------------------

  function paintNode(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    const x = n.x ?? 0
    const y = n.y ?? 0
    if (!isFinite(x) || !isFinite(y)) return
    if (n.type === 'root') {
      const r = ROOT_SCREEN_R / scale
      // Glow
      const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5)
      grd.addColorStop(0, 'rgba(124,77,255,0.35)')
      grd.addColorStop(1, 'rgba(124,77,255,0)')
      ctx.beginPath()
      ctx.arc(x, y, r * 2.5, 0, 2 * Math.PI)
      ctx.fillStyle = grd
      ctx.fill()
      // An image replaces the white disc and its CRL lettering.
      if (n.image && paintImage(ctx, n.image, x, y, r)) {
        paintRing(ctx, NODE_COLOR.root, x, y, r, scale)
        return
      }
      // Circle
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.fillStyle = NODE_COLOR.root
      ctx.fill()
      // Label
      ctx.font = `bold ${ROOT_SCREEN_FONT / scale}px Inter, sans-serif`
      ctx.fillStyle = LABEL_COLOR.root
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('CRL', x, y)
      return
    }
    const r = nodeR(n.type)

    // Main circle: the image if there is one and it has loaded, else flat.
    if (n.image && paintImage(ctx, n.image, x, y, r)) {
      paintRing(ctx, NODE_COLOR[n.type], x, y, r, scale)
    } else {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.fillStyle = NODE_COLOR[n.type]
      ctx.fill()
    }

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
  function paintHitArea(n: GraphNode, color: string, ctx: CanvasRenderingContext2D, scale: number) {
    const x = n.x ?? 0
    const y = n.y ?? 0
    if (!isFinite(x) || !isFinite(y)) return
    ctx.beginPath()
    ctx.arc(x, y, n.type === 'root' ? ROOT_SCREEN_R / scale : nodeR(n.type) + 6, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
</script>

<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { forceCollide, forceManyBody, forceRadial, forceX, forceY } from 'd3-force'
  import type ForceGraph from 'force-graph'
  import type { GraphData, GraphLink } from '#lib/types.ts'
  import { contract, seedRadial } from '#lib/graphLayout.ts'

  // The subset of d3's forceLink we drive. Typed locally rather than pulled
  // from d3-force so the generics don't have to be reconciled with
  // force-graph's own `ForceFn` declaration.
  interface LinkForce {
    distance(distance: number): LinkForce
    strength(strength: number): LinkForce
  }

  let { nodes, links }: GraphData = $props()

  let host: HTMLDivElement
  let graph: ForceGraph<GraphNode, GraphLink> | null = null
  // The fly-out runs once per view: on the first engine stop after warmup.
  // Later stops (after a drag cools down) must not replay it.
  let flown = false
  let raf = 0
  // Contracted (one category per subtree under CRL) is the default view.
  // `shownContracted` is what is actually on screen, so a toggle only
  // rebuilds when the choice really changed.
  let contracted = $state(true)
  let shownContracted: boolean | null = null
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

  // Configure the d3 forces. Runs before graphData() so the warmup ticks that
  // compute the layout use these forces rather than d3's defaults; the link
  // force already exists (force-graph creates it at construction) and keeps
  // these settings when the links are attached.
  function configureForces(g: ForceGraph<GraphNode, GraphLink>) {
    // Obsidian's layout is three forces: link springs at one uniform rest
    // length, all-pairs repulsion, and a pull toward the centre. No per-node
    // distance targets, which is why its graphs look organic rather than
    // ringed.
    const link = g.d3Force('link') as LinkForce | undefined
    link?.distance(LINK_DISTANCE).strength(LINK_FORCE)
    g.d3Force(
      'charge',
      forceManyBody<GraphNode>()
        .strength((n) => -REPEL_FORCE * REPEL_SCALE * (n.type === 'root' ? ROOT_REPEL : 1))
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
    g.d3Force(
      'depth',
      forceRadial<GraphNode>((n) => (n.depth ?? 0) * LINK_DISTANCE).strength((n) =>
        n.type === 'category' ? DEPTH_FORCE : 0
      )
    )
    g.d3Force('collide', forceCollide<GraphNode>(collideR).strength(1).iterations(4))
  }

  // Nodes start on top of CRL and ease out to the layout warmup already
  // computed. They are driven through fx/fy as well as x/y, so the positions
  // hold even if a drag reheats the engine mid-flight; the pins are released
  // when the flight lands. Skipped entirely for users who ask for reduced
  // motion, who just see the settled layout.
  function flyOut(g: ForceGraph<GraphNode, GraphLink>) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const flying = g
      .graphData()
      .nodes.filter((n) => n.type !== 'root')
      .map((n) => ({ n, x: n.x ?? 0, y: n.y ?? 0 }))
    const start = performance.now()
    // Once settled the engine is stopped and force-graph only repaints on
    // demand, so keep it painting every frame for the length of the flight.
    g.autoPauseRedraw(false)
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / FLY_OUT_MS)
      const eased = 1 - (1 - t) ** 3
      for (const f of flying) {
        f.n.fx = f.n.x = f.x * eased
        f.n.fy = f.n.y = f.y * eased
      }
      if (t < 1) {
        raf = requestAnimationFrame(step)
        return
      }
      for (const f of flying) {
        f.n.fx = undefined
        f.n.fy = undefined
      }
      g.autoPauseRedraw(true)
      // This frame's positions may land after force-graph has painted it.
      repaint(g)
    }
    // First step runs now, inside onEngineStop and before this frame paints,
    // so the very first frame on screen already shows every node at CRL.
    step(start)
  }

  // Re-setting the painter is force-graph's cheapest repaint request: the prop
  // is declared to notify a redraw without re-running the data update, so
  // nothing moves and the zoom logic is untouched.
  const repaint = (g: ForceGraph<GraphNode, GraphLink>) => g.nodeCanvasObject(paintNode)

  // CRL must never move. Holding it at the origin from the drag callbacks is
  // the fallback for touch, where hover (which disables dragging it at all,
  // below) is not known before the touch starts.
  function holdRoot(n: GraphNode) {
    n.fx = n.x = 0
    n.fy = n.y = 0
  }

  // Category and page nodes carry their own URL from the server, so nesting
  // depth never has to be reconstructed here.
  function handleNodeClick(n: GraphNode) {
    if (n.type === 'root') goto('/home')
    else if (n.url) goto(n.url)
  }

  // A view is always built from fresh copies of the server data: the force
  // simulation mutates whatever it is given (link.source/target become node
  // objects, nodes gain x/y/fx/fy), and `contract` must read clean ids.
  function view(contracted: boolean): GraphData {
    const fresh = { nodes: nodes.map((n) => ({ ...n })), links: links.map((l) => ({ ...l })) }
    // Seed rings one link length apart, so the seed is already roughly the
    // size the springs want and warmup only has to relax spacing.
    return seedRadial(contracted ? contract(fresh) : fresh, LINK_DISTANCE)
  }

  // Puts a view on screen with the same entrance as the first load: warmup
  // settles it before paint, then the first engine stop flies it out of CRL.
  function show(g: ForceGraph<GraphNode, GraphLink>, contracted: boolean) {
    shownContracted = contracted
    // A flight still in progress belongs to the outgoing view.
    if (raf) cancelAnimationFrame(raf)
    flown = false
    // Settle the whole layout before the first paint. force-graph defaults
    // alphaMin to 0, which means alpha never stops anything: warmup would run
    // its full count and the engine would then idle through every cooldown
    // tick before stopping. d3's own default ends warmup at convergence and
    // lets the engine stop on its first frame, which is the cue for the
    // fly-out. It goes back to 0 at that stop; see onEngineStop.
    g.d3AlphaMin(0.001)
    g.graphData(view(contracted))
  }

  onMount(async () => {
    // Dynamic import keeps the canvas library out of the server render: it is
    // the analog of next/dynamic with { ssr: false }.
    const { default: ForceGraphCtor } = await import('force-graph')
    const g = new ForceGraphCtor<GraphNode, GraphLink>(host)
    graph = g
    // Dev-only handle so layout can be measured from a browser console or a
    // test script (node positions, link crossings). `import.meta.env.DEV` is
    // a compile-time constant, so this line is removed from production builds.
    if (import.meta.env.DEV) (window as unknown as { __crlGraph: typeof g }).__crlGraph = g

    // Start decoding every node image now. A node paints flat until its image
    // arrives; each arrival asks for one repaint so it shows up even after the
    // engine has stopped.
    for (const url of new Set(nodes.flatMap((n) => (n.image ? [n.image] : [])))) {
      let img = images.get(url)
      if (!img) {
        img = new Image()
        img.src = url
        images.set(url, img)
      }
      if (!img.complete) img.addEventListener('load', () => repaint(g), { once: true })
    }

    configureForces(g)

    g.width(window.innerWidth)
      .height(window.innerHeight)
      .backgroundColor(BG)
      .nodeRelSize(1)
      .nodeCanvasObjectMode(() => 'replace')
      .nodeCanvasObject(paintNode)
      .nodePointerAreaPaint(paintHitArea)
      .linkColor((l) => (l.kind === 'wikilink' ? 'rgba(124,77,255,0.55)' : 'rgba(100,100,140,0.3)'))
      .linkWidth((l) => (l.kind === 'wikilink' ? 1.5 : 1))
      // Warmup settles a view before its first paint (see show()); the count
      // is only a safety cap, alphaMin is what actually ends it.
      .warmupTicks(1000)
      .cooldownTicks(300)
      .d3VelocityDecay(0.4)
      .enableNodeDrag(true)
      .onNodeClick(handleNodeClick)
      // Dragging is decided at mousedown from force-graph's enableNodeDrag,
      // and hover is always known by then on a mouse, so turning it off while
      // the pointer is over CRL means the root cannot even start a drag (and
      // so cannot reheat the graph).
      .onNodeHover((n) => g.enableNodeDrag(n?.type !== 'root'))
      .onNodeDrag((n) => {
        if (n.type === 'root') holdRoot(n)
      })
      // Clear fx/fy on release so the simulation resumes for that node.
      .onNodeDragEnd((n) => {
        if (n.type === 'root') {
          holdRoot(n)
          return
        }
        n.fx = undefined
        n.fy = undefined
      })
      // No camera work here: force-graph already picks a one-time zoom of
      // 4 / cbrt(nodeCount) and leaves it alone once the user scrolls, and CRL
      // is pinned at world (0,0), which is the canvas centre.
      .onEngineStop(() => {
        if (flown) return
        flown = true
        // alphaMin has done its job (ending warmup) and must not outlive it.
        // A drag raises alphaTarget, not alpha, and the stop check runs before
        // the tick that would lift alpha back above the minimum, so with it
        // left on every drag stops the engine on the frame it starts: the
        // dragged node follows the cursor and nothing else ever reacts.
        g.d3AlphaMin(0)
        flyOut(g)
      })

    show(g, contracted)
  })

  // Not returned from onMount: Svelte 5 only honours a synchronous return.
  // onDestroy also runs during SSR, where there is no cancelAnimationFrame;
  // `raf` is only ever non-zero in the browser.
  onDestroy(() => {
    if (raf) cancelAnimationFrame(raf)
    graph?._destructor()
  })

  $effect(() => {
    // `w`/`h` are read before `graph` on purpose: `graph` is not reactive, so a
    // leading `graph &&` would short-circuit on the first run (before onMount's
    // dynamic import resolves) and the effect would register no dependencies.
    // The truthiness guard also skips the zero values present during SSR.
    if (w && h) graph?.width(w).height(h)
  })

  $effect(() => {
    // Same ordering rule as above: read `contracted` before the guard, or the
    // effect registers no dependency on its first run and never fires again.
    const want = contracted
    if (graph && want !== shownContracted) show(graph, want)
  })
</script>

<svelte:window bind:innerWidth={w} bind:innerHeight={h} />

<div bind:this={host} class="w-screen h-screen overflow-hidden"></div>

<label
  class="fixed top-4 right-4 z-10 flex items-center gap-2 rounded-lg bg-void-900/80 border border-void-700 px-3 py-2 text-xs text-slate-300 select-none cursor-pointer"
>
  <input type="checkbox" bind:checked={contracted} class="accent-violet-500" />
  Contract categories
</label>
