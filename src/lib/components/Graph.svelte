<script module lang="ts">
  import { forceCollide, forceManyBody, forceRadial, forceX, forceY } from 'd3-force'
  import type ForceGraph from 'force-graph'
  import type { GraphLink, GraphNode } from '#lib/types.ts'
  import { BG, collideR, images, paintHitArea, paintLink, paintNode, paintSignal, ROOT_SCREEN_R } from '#lib/graphPainter.ts'
  import { shootingStar, ZOOM_MS } from '#lib/starfield.ts'

  // The camera move between /graph and /about while it runs: the dive into
  // CRL on the way there, or the rise out of it on the way back. Module-level
  // so the painter below can read it; cleared whenever a graph mounts.
  // `kRef` is the zoom at which CRL is its normal 64px.
  let zoomFx: { kind: 'dive' | 'rise'; kRef: number; start: number } | null = null
  // CRL fades out over the dive from this share on, revealing the stars that
  // /about's sun and planets then appear on; the rise fades it back in over
  // the same share at its start, so it never pops in at full strength.
  const DIVE_FADE_FROM = 0.55
  const RISE_FADE_UNTIL = 1 - DIVE_FADE_FROM

  // Vault nodes: paintNode plus a dimmed hint under CRL saying where clicking
  // it goes, the same hint /about shows under CrlNode. Screen-sized like the
  // disc, and kept within ~50px of CRL's centre, inside the space collision
  // keeps clear at the default zoom. During a dive or rise CRL scales with
  // the camera (`scale / kRef`) instead of holding its screen size, so the
  // camera visibly flies into or out of it, and it fades as described above.
  function paintVault(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    if (n.type !== 'root' || !zoomFx) {
      paintNode(n, ctx, scale)
      if (n.type === 'root') paintHint(n, ctx, scale)
      return
    }
    const t = Math.min(1, (performance.now() - zoomFx.start) / ZOOM_MS)
    ctx.save()
    if (zoomFx.kind === 'dive') {
      ctx.globalAlpha = t < DIVE_FADE_FROM ? 1 : 1 - (t - DIVE_FADE_FROM) / (1 - DIVE_FADE_FROM)
    } else ctx.globalAlpha = Math.min(1, t / RISE_FADE_UNTIL)
    paintNode(n, ctx, scale, scale / zoomFx.kRef)
    ctx.restore()
    // The rise ends on the normal view: back to the constant-size CRL.
    if (zoomFx.kind === 'rise' && t === 1) zoomFx = null
  }

  function paintHint(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    ctx.font = `${12 / scale}px Inter, sans-serif`
    ctx.fillStyle = '#64748b' // slate-500, as on /about
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText('Click to go to About', n.x ?? 0, (n.y ?? 0) + (ROOT_SCREEN_R + 6) / scale)
  }

  // -------------------------------------------------------------------------
  // Visual constants
  // -------------------------------------------------------------------------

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

  // How far the camera dives into CRL on the way to /about (and rises out of
  // it on the way back): far enough that every other node leaves the screen,
  // since CRL stays a constant 64px and so is all that remains.
  const DIVE_ZOOM = 12

  // The subset of d3's forceLink we drive. Typed locally rather than pulled
  // from d3-force so the generics don't have to be reconciled with
  // force-graph's own `ForceFn` declaration.
  interface LinkForce {
    distance(distance: number): LinkForce
    strength(strength: number): LinkForce
  }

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

  // CRL must never move. Holding it at the origin from the drag callbacks is
  // the fallback for touch, where hover (which disables dragging it at all,
  // below) is not known before the touch starts.
  function holdRoot(n: GraphNode) {
    n.fx = n.x = 0
    n.fy = n.y = 0
  }
</script>

<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { afterNavigate, goto } from '$app/navigation'
  import type { GraphData } from '#lib/types.ts'
  import { contract, seedRadial } from '#lib/graphLayout.ts'
  import { arrival, reducedMotion, starfield, zoomStars } from '#lib/starfield.ts'
  import { isGuest, Ships } from '#lib/ships.svelte.ts'
  import ShipsUI from '#lib/components/ShipsUI.svelte'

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
  // Coming back from /about, the graph rises out of CRL instead of flying
  // out of it: the reverse of the dive that led there.
  let fromAbout = false
  afterNavigate((nav) => {
    fromAbout = nav.from?.url.pathname === '/about'
  })

  // Visitors' spaceships, behind the "Show spaceships" toggle. Vault nodes
  // never move because of them: while ships are shown every vault node is
  // pinned where it settled, so only the ships answer the forces.
  // svelte-ignore state_referenced_locally
  const vaultIds = new Set(nodes.map((n) => n.id))
  // First parent of every vault node in the full tree, so a ship docked to a
  // sub-category the contracted view hides is drawn at the category above it.
  // svelte-ignore state_referenced_locally
  const vaultParent = new Map<string, string>()
  // svelte-ignore state_referenced_locally
  for (const l of links) if (!vaultParent.has(l.target)) vaultParent.set(l.target, l.source)
  const ships = new Ships(vaultIds, (at) => applyShips(at), (id) => graph?.graphData().nodes.find((n) => n.id === id))
  // Set when ships are hidden: the vault pins come off at the next engine
  // stop, once the rebuild without ships has settled (it changes nothing).
  let unpinOnStop = false
  // Where the world origin last sat on screen, for the starfield's pan. NaN
  // until the first camera event. Plain numbers: onZoom fires every frame.
  let lastOffX = NaN
  let lastOffY = NaN

  function paint(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    if (isGuest(n.id)) ships.paintShip(n, ctx, scale)
    else paintVault(n, ctx, scale)
    ships.paintRing(n, ctx, scale)
  }

  // Rebuilds the graph data as the vault view on screen plus the ships to
  // show (none when the toggle is off), reusing every node object so nothing
  // already on screen moves. A ship new to the screen starts at `at` or next
  // to its parent; the short warmup (alphaMin, as in show()) then settles
  // only the ships, the vault being pinned.
  function applyShips(at?: { id: string; x: number; y: number }) {
    const g = graph
    if (!g) return
    const cur = g.graphData()
    const vault = cur.nodes.filter((n) => !isGuest(n.id))
    for (const n of vault) {
      if (n.type === 'root') continue
      n.fx = n.x
      n.fy = n.y
    }
    const onScreen = new Map(cur.nodes.map((n) => [n.id, n]))
    const shown = ships.on ? ships.shown() : { nodes: [], links: [] }
    // A ship's parent on screen: a ship parent as is, a vault parent hidden
    // in the contracted view as its nearest ancestor on screen.
    const dockedTo = (target: string) => {
      if (isGuest(target)) return target
      let id: string | undefined = target
      while (id && !onScreen.has(id)) id = vaultParent.get(id)
      return id ?? 'crl'
    }
    // Ships come oldest first, so a parent ship is placed (and in onScreen)
    // before the ships docked to it.
    const guestNodes = shown.nodes.map((s): GraphNode => {
      const existing = onScreen.get(s.id)
      if (existing) return existing
      const parentId = shown.links.find((l) => l.source === s.id)?.target
      const near = at?.id === s.id ? at : onScreen.get(parentId ? dockedTo(parentId) : 'crl')
      const jitter = () => (Math.random() - 0.5) * 40
      const n: GraphNode = { id: s.id, name: s.name, type: s.type, x: (near?.x ?? 0) + jitter(), y: (near?.y ?? 0) + jitter() }
      onScreen.set(s.id, n)
      return n
    })
    const guestLinks = shown.links.map((l): GraphLink => ({ source: dockedTo(l.target), target: l.source, kind: 'hierarchy' }))
    const endpoint = (e: unknown) => (typeof e === 'object' && e ? (e as GraphNode).id : String(e))
    const vaultLinks = cur.links.filter((l) => !isGuest(endpoint(l.target)))
    g.d3AlphaMin(0.001)
    g.graphData({ nodes: [...vault, ...guestNodes], links: [...vaultLinks, ...guestLinks] })
  }

  async function toggleShips(e: Event) {
    const box = e.currentTarget as HTMLInputElement
    if (box.checked) {
      if (!(await ships.load())) {
        box.checked = false
        return
      }
      ships.on = true
      // The ships join the graph invisible, and a radar ring from CRL reveals
      // each one (and its edge) as it passes.
      ships.sweep()
    } else {
      ships.on = false
      ships.panel = null
      ships.mode = 'view'
      unpinOnStop = true
    }
    applyShips()
  }

  // Nodes start on top of CRL and ease out to the layout warmup already
  // computed. They are driven through fx/fy as well as x/y, so the positions
  // hold even if a drag reheats the engine mid-flight; the pins are released
  // when the flight lands. Skipped entirely for users who ask for reduced
  // motion, who just see the settled layout.
  function flyOut(g: ForceGraph<GraphNode, GraphLink>, landed: () => void) {
    if (reducedMotion()) return landed()
    const flying = g
      .graphData()
      .nodes.filter((n) => n.type !== 'root')
      .map((n) => ({ n, x: n.x ?? 0, y: n.y ?? 0 }))
    const start = performance.now()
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
      landed()
    }
    // First step runs now, inside onEngineStop and before this frame paints,
    // so the very first frame on screen already shows every node at CRL.
    step(start)
  }

  // Re-setting the painter is force-graph's cheapest repaint request: the prop
  // is declared to notify a redraw without re-running the data update, so
  // nothing moves and the zoom logic is untouched.
  const repaint = (g: ForceGraph<GraphNode, GraphLink>) => g.nodeCanvasObject(paint)

  // Category and page nodes carry their own URL from the server, so nesting
  // depth never has to be reconstructed here.
  function handleNodeClick(n: GraphNode) {
    if (ships.on && ships.mode === 'linking') {
      if (ships.canLink(n)) ships.link(n.id)
      return
    }
    if (isGuest(n.id)) ships.openPanel(n)
    else if (n.type === 'root') diveIntoCrl()
    else if (n.url) goto(n.url)
  }

  // CRL's click: the camera dives into CRL with the stars. CRL grows with the
  // camera while every other node streams off the screen, then fades out, and
  // /about's sun and planets appear in its place.
  async function diveIntoCrl() {
    if (!graph || reducedMotion()) return goto('/about')
    zoomFx = { kind: 'dive', kRef: graph.zoom(), start: performance.now() }
    graph.centerAt(0, 0, ZOOM_MS)
    graph.zoom(graph.zoom() * DIVE_ZOOM, ZOOM_MS)
    await zoomStars(1, ZOOM_MS)
    arrival.byDive = true
    goto('/about')
  }

  // Arriving from /about: start dived into CRL and pull back out to the
  // default zoom, the stars streaming inward with it, CRL shrinking back to
  // its normal size as it fades in.
  function riseFromCrl(g: ForceGraph<GraphNode, GraphLink>) {
    if (reducedMotion()) return
    const k = g.zoom()
    zoomFx = { kind: 'rise', kRef: k, start: performance.now() }
    g.centerAt(0, 0, 0)
    g.zoom(k * DIVE_ZOOM, 0)
    // Back to exactly the auto zoom, so force-graph still treats the view as
    // untouched and re-fits it when the Contract toggle changes the graph.
    g.zoom(k, ZOOM_MS)
    zoomStars(-1, ZOOM_MS)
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
    zoomFx = null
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
      .nodeCanvasObject(paint)
      .nodePointerAreaPaint(paintHitArea)
      // Edges are dotted trails with a comet running parent -> child; a
      // ship's edges are a green comms line with a heartbeat blip instead,
      // hidden until the radar finds the ship and then drawn out by its first
      // signal.
      .linkCanvasObjectMode(() => 'replace')
      .linkCanvasObject((l, ctx) => {
        const t = l.target as unknown as GraphNode | string
        if (typeof t !== 'object' || !isGuest(t.id)) return paintLink(l, ctx)
        const out = ships.edgeDrawOut(l)
        if (out !== false) paintSignal(l, ctx, out)
      })
      // Stars twinkle and comets fly even when the layout is still, so the
      // canvas repaints every frame instead of only while the engine runs.
      .autoPauseRedraw(false)
      // Warmup settles a view before its first paint (see show()); the count
      // is only a safety cap, alphaMin is what actually ends it.
      .warmupTicks(1000)
      .cooldownTicks(300)
      .d3VelocityDecay(0.4)
      .enableNodeDrag(true)
      .onNodeClick(handleNodeClick)
      // With ships shown, empty space launches one (or closes a ship's panel).
      // One at a time: a launched ship must be docked or destroyed first.
      // Without, it summons a shooting star through the click.
      .onBackgroundClick((e) => {
        if (!ships.on) return shootingStar(e.clientX, e.clientY)
        if (ships.mode !== 'view') return
        if (ships.panel) {
          ships.panel = null
          return
        }
        if (ships.pendingId) return
        const rect = host.getBoundingClientRect()
        ships.startPlacing(g.screen2GraphCoords(e.clientX - rect.left, e.clientY - rect.top))
      })
      .onRenderFramePre(() => ships.framePre(g.graphData().nodes, g.zoom()))
      .onRenderFramePost((ctx) => ships.framePost(g.graphData().nodes, ctx))
      // The sky pans with the camera: each move of the world origin on screen
      // (CSS px from the canvas centre) is added to the starfield's pan, so it
      // carries on from wherever it was, on this page or another.
      .onZoom(({ k, x, y }) => {
        const offX = -x * k
        const offY = -y * k
        if (!Number.isNaN(lastOffX)) {
          starfield.pan.x += offX - lastOffX
          starfield.pan.y += offY - lastOffY
        }
        lastOffX = offX
        lastOffY = offY
      })
      // Dragging is decided at mousedown from force-graph's enableNodeDrag,
      // and hover is always known by then on a mouse, so turning it off while
      // the pointer is over CRL means the root cannot even start a drag (and
      // so cannot reheat the graph).
      .onNodeHover((n) => g.enableNodeDrag(n?.type !== 'root'))
      .onNodeDrag((n) => {
        if (n.type === 'root') holdRoot(n)
      })
      // Clear fx/fy on release so the simulation resumes for that node. While
      // ships are shown a vault node is re-pinned where it was dropped.
      .onNodeDragEnd((n) => {
        if (n.type === 'root') {
          holdRoot(n)
          return
        }
        const pin = ships.on && !isGuest(n.id)
        n.fx = pin ? n.x : undefined
        n.fy = pin ? n.y : undefined
      })
      // No camera work here: force-graph already picks a one-time zoom of
      // 4 / cbrt(nodeCount) and leaves it alone once the user scrolls, and CRL
      // is pinned at world (0,0), which is the canvas centre.
      .onEngineStop(() => {
        // alphaMin has done its job (ending warmup) and must not outlive it.
        // A drag raises alphaTarget, not alpha, and the stop check runs before
        // the tick that would lift alpha back above the minimum, so with it
        // left on every drag stops the engine on the frame it starts: the
        // dragged node follows the cursor and nothing else ever reacts.
        g.d3AlphaMin(0)
        if (unpinOnStop) {
          unpinOnStop = false
          for (const n of g.graphData().nodes) {
            if (n.type === 'root') continue
            n.fx = undefined
            n.fy = undefined
          }
        }
        if (flown) return
        flown = true
        // Only the first view after arriving rises; a Contract toggle later
        // flies out as usual. A new view starts without ships; they come back
        // once it has landed, pinned to the new layout.
        if (fromAbout) riseFromCrl(g)
        else flyOut(g, () => ships.on && applyShips())
        fromAbout = false
      })

    show(g, contracted)
  })

  // Not returned from onMount: Svelte 5 only honours a synchronous return.
  // onDestroy also runs during SSR, where there is no cancelAnimationFrame;
  // `raf` is only ever non-zero in the browser.
  onDestroy(() => {
    if (raf) cancelAnimationFrame(raf)
    zoomFx = null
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

<div class="fixed top-4 right-4 z-10 flex flex-col items-end gap-2">
  <label class="ship-btn">
    <input type="checkbox" bind:checked={contracted} class="sr-only" />
    <span class="ship-led" aria-hidden="true"></span>
    Contract categories
  </label>
  <!-- Locked while a launched ship still needs docking or destroying, so an
       unattached ship cannot be left behind. -->
  <label class="ship-btn">
    <input type="checkbox" checked={ships.on} disabled={!!ships.pendingId} onchange={toggleShips} class="sr-only" />
    <span class="ship-led" aria-hidden="true"></span>
    Show spaceships
  </label>
</div>

<ShipsUI {ships} />
