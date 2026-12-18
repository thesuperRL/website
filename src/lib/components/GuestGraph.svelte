<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import type ForceGraph from 'force-graph'
  import type { GraphData, GraphLink, GraphNode, GuestGraph, GuestNode } from '#lib/types.ts'
  import { seedRadial } from '#lib/graphLayout.ts'
  import { BG, images, nodeR, paintHitArea, paintLabel, paintLink, paintNode, ROOT_SCREEN_R } from '#lib/graphPainter.ts'
  import { paintShip, shipFor } from '#lib/spaceships.ts'
  import { reducedMotion } from '#lib/starfield.ts'
  import { configureForces, holdRoot, LINK_DISTANCE } from '#lib/components/Graph.svelte'

  // Guest nodes are pixel spaceships, one of the presets picked by id, so a
  // visitor's node keeps its ship; amber marks the linking UI for them.
  const GUEST_COLOR = '#f59e0b'
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
  const isGuest = (id: string) => UUID.test(id)

  let { vault, guest }: { vault: GraphData; guest: GuestGraph } = $props()

  // Guest data as of now: the server's plus whatever was created this visit.
  // Plain (not $state): only merged() reads it, and it hands force-graph copies.
  // svelte-ignore state_referenced_locally
  const localGuest: GuestGraph = { nodes: [...guest.nodes], links: [...guest.links] }
  // svelte-ignore state_referenced_locally
  const vaultIds = new Set(vault.nodes.map((n) => n.id))

  let host: HTMLDivElement
  let graph: ForceGraph<GraphNode, GraphLink> | null = null
  let settled = false
  let w = $state(0)
  let h = $state(0)

  let mode: 'view' | 'placing' | 'linking' = $state('view')
  // The node this visitor just made, and the token that lets them link it.
  let pendingId: string | null = $state(null)
  let pendingToken: string | null = null
  // A guest category may also hang directly under CRL; a page may not.
  let pendingIsCategory = false
  // Set by a first Done on a node with no edges; the next Done destroys it.
  let warnUnattached = $state(false)
  let toast: string | null = $state(null)
  let panel: { name: string; author?: string | null; text?: string | null; url?: string; urlLabel?: string } | null =
    $state(null)
  // World position of the background click that opened the modal.
  let placeAt = { x: 0, y: 0 }

  let modalName = $state('')
  let modalType: 'category' | 'page' = $state('page')
  let modalText = $state('')
  let modalAuthor = $state('')
  let modalError = $state('')
  let submitting = $state(false)

  // A guest node counts as attached while it has an edge to a node that is
  // on the graph right now.
  const isAttached = (id: string) => localGuest.links.some((l) => l.source === id && vaultIds.has(l.target))

  // Vault graph plus guest nodes, full view: contract() would drop every
  // category not directly under CRL, guests linked below them included.
  // Guest edges are stored guest -> category but drawn parent -> child, so
  // they are flipped; an edge to a category that has since left the vault is
  // skipped (force-graph throws on a link to a missing node). Unattached
  // guest nodes are not shown at all, except the one this visitor is still
  // placing: one whose creator left before drawing an edge, or whose parent
  // left the vault, should not be on the graph.
  function merged(): GraphData {
    const nodes: GraphNode[] = [
      ...vault.nodes.map((n) => ({ ...n })),
      ...localGuest.nodes
        .filter((g) => g.id === pendingId || isAttached(g.id))
        .map((g): GraphNode => ({ id: g.id, name: g.name, type: g.type }))
    ]
    const shown = new Set(nodes.map((n) => n.id))
    const links: GraphLink[] = [
      ...vault.links.map((l) => ({ ...l })),
      ...localGuest.links
        .filter((l) => vaultIds.has(l.target) && shown.has(l.source))
        .map((l): GraphLink => ({ source: l.target, target: l.source, kind: 'hierarchy' }))
    ]
    return seedRadial({ nodes, links }, LINK_DISTANCE)
  }

  // Swap in fresh data without the layout jumping: nodes already on screen
  // keep the positions they settled at, and the new node (if any) starts at
  // `at`. Warmup is off after the first load, so the change animates.
  function update(at?: { id: string; x: number; y: number }) {
    if (!graph) return
    const data = merged()
    const prev = new Map(graph.graphData().nodes.map((n) => [n.id, n]))
    for (const n of data.nodes) {
      const p = n.id === at?.id ? at : prev.get(n.id)
      if (p && n.type !== 'root') {
        n.x = p.x
        n.y = p.y
      }
    }
    graph.graphData(data)
  }

  const canLink = (n: GraphNode) =>
    (n.type === 'category' && !isGuest(n.id)) || (n.type === 'root' && pendingIsCategory)

  // Ships drift: each guest node random-walks within WANDER_R (world units)
  // of where the simulation put it, nose turning toward where it is heading.
  // The walk is an offset added to the simulated position just before each
  // frame paints and taken off again right after it, so links, labels and
  // the ship move together while the d3 tick, drags and the layout only ever
  // see the simulated position.
  const WANDER_R = 20
  const WANDER_PUSH = 50 // random acceleration, world units / s^2
  const WANDER_PULL = 0.8 // spring back toward the simulated position, / s^2
  const WANDER_DRAG = 0.8 // velocity lost per second
  const TURN_RATE = 3 // how fast the nose swings to the heading, / s
  const drift = new Map<string, { ox: number; oy: number; vx: number; vy: number; heading: number }>()
  // Whether this frame's offsets are currently applied (and must come off).
  let shifted = false
  let lastFrame = 0

  function wander() {
    const now = performance.now()
    const dt = Math.min(0.05, (now - lastFrame) / 1000)
    lastFrame = now
    if (!graph || !dt || reducedMotion()) return
    for (const n of graph.graphData().nodes) {
      if (!isGuest(n.id) || n.x === undefined || n.y === undefined) continue
      let d = drift.get(n.id)
      if (!d) drift.set(n.id, (d = { ox: 0, oy: 0, vx: 0, vy: 0, heading: 0 }))
      // A dragged (pinned) ship holds still and restarts from its new spot.
      if (n.fx !== undefined && n.fx !== null) {
        d.ox = d.oy = d.vx = d.vy = 0
        continue
      }
      d.vx += ((Math.random() * 2 - 1) * WANDER_PUSH - d.ox * WANDER_PULL - d.vx * WANDER_DRAG) * dt
      d.vy += ((Math.random() * 2 - 1) * WANDER_PUSH - d.oy * WANDER_PULL - d.vy * WANDER_DRAG) * dt
      d.ox += d.vx * dt
      d.oy += d.vy * dt
      const off = Math.hypot(d.ox, d.oy)
      if (off > WANDER_R) {
        d.ox *= WANDER_R / off
        d.oy *= WANDER_R / off
      }
      // Turn the nose (drawn pointing up) toward the velocity, by the
      // shortest way round; a ship barely moving keeps its heading.
      if (Math.hypot(d.vx, d.vy) > 0.3) {
        const target = Math.atan2(d.vy, d.vx) + Math.PI / 2
        const turn = Math.atan2(Math.sin(target - d.heading), Math.cos(target - d.heading))
        d.heading += turn * Math.min(1, TURN_RATE * dt)
      }
      n.x += d.ox
      n.y += d.oy
    }
    shifted = true
  }

  function unshift() {
    if (!shifted || !graph) return
    shifted = false
    for (const n of graph.graphData().nodes) {
      const d = drift.get(n.id)
      if (!d || n.x === undefined || n.y === undefined) continue
      n.x -= d.ox
      n.y -= d.oy
    }
  }

  function paint(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    if (isGuest(n.id)) {
      // A little larger than a vault node of the same type: a ship's
      // silhouette has gaps a disc does not.
      const r = nodeR(n.type) + 3
      ctx.save()
      ctx.translate(n.x ?? 0, n.y ?? 0)
      ctx.rotate(drift.get(n.id)?.heading ?? 0)
      paintShip(ctx, shipFor(n.id), 0, 0, 2 * r)
      ctx.restore()
      paintLabel(n, ctx, scale, r)
    } else paintNode(n, ctx, scale)
    // While linking, ring every node the new one can hang under. CRL is drawn
    // at a constant screen size, so its ring is too.
    if (mode === 'linking' && canLink(n)) {
      ctx.beginPath()
      ctx.arc(n.x ?? 0, n.y ?? 0, n.type === 'root' ? (ROOT_SCREEN_R + 6) / scale : 22, 0, 2 * Math.PI)
      ctx.strokeStyle = GUEST_COLOR
      ctx.lineWidth = 2 / scale
      ctx.stroke()
    }
  }

  // Same cheap repaint request as Graph.svelte: re-setting the painter.
  const repaint = () => graph?.nodeCanvasObject(paint)

  function flash(msg: string) {
    toast = msg
    setTimeout(() => (toast = null), 2500)
  }

  function openPanel(n: GraphNode) {
    if (n.type === 'root') {
      panel = { name: 'CRL', url: '/about', urlLabel: 'About Ryan' }
      return
    }
    const g: GuestNode | undefined = localGuest.nodes.find((x) => x.id === n.id)
    panel = g ? { name: g.name, author: g.author, text: g.text } : { name: n.name, url: n.url, urlLabel: 'Visit page' }
  }

  async function linkTo(target: string) {
    if (!pendingId || !pendingToken) return
    const source = pendingId
    if (localGuest.links.some((l) => l.source === source && l.target === target)) return
    const res = await fetch('/make-my-graph/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, target, editToken: pendingToken })
    })
    if (!res.ok) {
      flash(res.status === 429 ? 'Too many submissions, try again later' : 'Could not draw that edge')
      return
    }
    localGuest.links = [...localGuest.links, { source, target }]
    warnUnattached = false
    update()
  }

  async function submitNode(e: SubmitEvent) {
    e.preventDefault()
    const name = modalName.trim().slice(0, 60)
    if (!name) {
      modalError = 'Name is required'
      return
    }
    const type = modalType
    const author = modalAuthor.trim().slice(0, 40) || null
    submitting = true
    const res = await fetch('/make-my-graph/nodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, text: type === 'page' ? modalText.slice(0, 2000) : null, author })
    }).catch(() => null)
    submitting = false
    if (!res?.ok) {
      modalError = res?.status === 429 ? 'Too many submissions, try again later' : 'Server error'
      return
    }
    // `text` comes back rendered and sanitized; the raw input is never shown.
    const { id, editToken, text } = (await res.json()) as { id: string; editToken: string; text: string | null }
    localGuest.nodes = [...localGuest.nodes, { id, name, type, text, author, created_at: new Date().toISOString() }]
    pendingId = id
    pendingToken = editToken
    pendingIsCategory = type === 'category'
    warnUnattached = false
    mode = 'view'
    modalName = modalText = modalAuthor = modalError = ''
    update({ id, ...placeAt })
  }

  // Done. A node may not stay unattached: the first Done only warns, and a
  // second one destroys it, with a little explosion where its ship was.
  async function finish() {
    if (pendingId && pendingToken && !isAttached(pendingId)) {
      if (!warnUnattached) {
        warnUnattached = true
        return
      }
      const id = pendingId
      const res = await fetch('/make-my-graph/nodes', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, editToken: pendingToken })
      }).catch(() => null)
      if (!res?.ok) {
        flash(res?.status === 429 ? 'Too many submissions, try again later' : 'Could not destroy that node')
        return
      }
      // Where the ship is drawn: its simulated position plus its drift.
      const n = graph?.graphData().nodes.find((x) => x.id === id)
      const d = drift.get(id)
      if (n && !reducedMotion()) explode((n.x ?? 0) + (d?.ox ?? 0), (n.y ?? 0) + (d?.oy ?? 0))
      localGuest.nodes = localGuest.nodes.filter((g) => g.id !== id)
      drift.delete(id)
    }
    pendingId = null
    pendingToken = null
    warnUnattached = false
    mode = 'view'
    update()
  }

  // A pixel explosion: a white flash, then sparks flying out and cooling
  // from white through yellow to red as they fade. Painted in world units
  // after the nodes (onRenderFramePost), so it sits over the graph.
  const EXPLOSION_MS = 900
  const SPARK_COLORS = ['#ffffff', '#fff7c2', '#ffd24d', '#ff9f1c', '#ef4444']
  let explosions: { x: number; y: number; start: number; sparks: { a: number; reach: number; size: number }[] }[] = []

  function explode(x: number, y: number) {
    const sparks = Array.from({ length: 18 }, () => ({
      a: Math.random() * 2 * Math.PI,
      reach: 18 + Math.random() * 26,
      size: 2 + Math.floor(Math.random() * 3)
    }))
    explosions.push({ x, y, start: performance.now(), sparks })
  }

  function paintExplosions(ctx: CanvasRenderingContext2D) {
    const now = performance.now()
    explosions = explosions.filter((e) => now - e.start < EXPLOSION_MS)
    for (const e of explosions) {
      const t = (now - e.start) / EXPLOSION_MS
      ctx.save()
      if (t < 0.15) {
        const r = 12 * (t / 0.15)
        ctx.globalAlpha = 1 - t / 0.15
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(e.x - r, e.y - r, 2 * r, 2 * r)
      }
      ctx.globalAlpha = 1 - t
      ctx.fillStyle = SPARK_COLORS[Math.min(SPARK_COLORS.length - 1, Math.floor(t * SPARK_COLORS.length))]
      const out = 1 - (1 - t) ** 2
      for (const s of e.sparks) {
        ctx.fillRect(e.x + Math.cos(s.a) * s.reach * out - s.size / 2, e.y + Math.sin(s.a) * s.reach * out - s.size / 2, s.size, s.size)
      }
      ctx.restore()
    }
  }

  onMount(async () => {
    const { default: ForceGraphCtor } = await import('force-graph')
    const g = new ForceGraphCtor<GraphNode, GraphLink>(host)
    graph = g

    for (const url of new Set(vault.nodes.flatMap((n) => (n.image ? [n.image] : [])))) {
      let img = images.get(url)
      if (!img) {
        img = new Image()
        img.src = url
        images.set(url, img)
      }
      if (!img.complete) img.addEventListener('load', repaint, { once: true })
    }

    configureForces(g)

    g.width(window.innerWidth)
      .height(window.innerHeight)
      .backgroundColor(BG)
      .nodeRelSize(1)
      .nodeCanvasObjectMode(() => 'replace')
      .nodeCanvasObject(paint)
      .nodePointerAreaPaint(paintHitArea)
      // Same comet edges as /graph, and the same every-frame repaint.
      .linkCanvasObjectMode(() => 'replace')
      .linkCanvasObject(paintLink)
      .autoPauseRedraw(false)
      .onRenderFramePre(wander)
      .onRenderFramePost((ctx) => {
        unshift()
        paintExplosions(ctx)
      })
      .warmupTicks(1000)
      .cooldownTicks(300)
      .d3VelocityDecay(0.4)
      .onNodeClick((n) => {
        if (mode === 'linking') {
          if (canLink(n)) linkTo(n.id)
          return
        }
        openPanel(n)
      })
      .onBackgroundClick((e) => {
        if (mode !== 'view') return
        if (panel) {
          panel = null
          return
        }
        const rect = host.getBoundingClientRect()
        placeAt = g.screen2GraphCoords(e.clientX - rect.left, e.clientY - rect.top)
        mode = 'placing'
      })
      // CRL cannot be dragged; see Graph.svelte.
      .onNodeHover((n) => g.enableNodeDrag(n?.type !== 'root'))
      .onNodeDrag((n) => {
        if (n.type === 'root') holdRoot(n)
      })
      .onNodeDragEnd((n) => {
        if (n.type === 'root') {
          holdRoot(n)
          return
        }
        n.fx = undefined
        n.fy = undefined
      })
      // Same alphaMin dance as Graph.svelte: it ends the first warmup at
      // convergence, then must go back to 0 or drags stall. Later updates
      // skip warmup so a new node or edge animates into place.
      .onEngineStop(() => {
        if (settled) return
        settled = true
        g.d3AlphaMin(0).warmupTicks(0)
      })

    g.d3AlphaMin(0.001)
    g.graphData(merged())
  })

  onDestroy(() => graph?._destructor())

  $effect(() => {
    // Reactive reads first; see Graph.svelte.
    if (w && h) graph?.width(w).height(h)
  })

  $effect(() => {
    // Rings on linkable categories follow the mode.
    void mode
    repaint()
  })
</script>

<svelte:window bind:innerWidth={w} bind:innerHeight={h} />

<div bind:this={host} class="w-screen h-screen overflow-hidden"></div>

<p
  class="fixed top-4 left-4 z-10 rounded-lg bg-void-900/80 border border-void-700 px-3 py-2 text-xs text-slate-300 select-none"
>
  Click empty space to add a node
</p>

{#if pendingId}
  <div
    class="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg bg-void-900/90 border border-void-700 px-4 py-2 text-sm text-slate-300"
  >
    {#if mode === 'linking'}
      <span class="text-amber-400">Click a ringed node to draw an edge</span>
      <button onclick={() => (mode = 'view')} class="rounded bg-void-800 border border-void-700 px-2 py-1 hover:border-violet-500">
        Stop
      </button>
    {:else if warnUnattached}
      <span class="text-red-400">Unattached ships get destroyed. Draw an edge, or confirm to destroy yours.</span>
      <button onclick={() => (mode = 'linking')} class="rounded bg-void-800 border border-void-700 px-2 py-1 hover:border-violet-500">
        Draw edges
      </button>
    {:else}
      <span>Your node is on the graph</span>
      <button onclick={() => (mode = 'linking')} class="rounded bg-void-800 border border-void-700 px-2 py-1 hover:border-violet-500">
        Draw edges
      </button>
    {/if}
    <button
      onclick={finish}
      class="rounded bg-void-800 border px-2 py-1 {warnUnattached ? 'border-red-500 text-red-300 hover:border-red-400' : 'border-void-700 hover:border-violet-500'}"
    >
      {warnUnattached ? 'Destroy it' : 'Done'}
    </button>
  </div>
{/if}

{#if toast}
  <div
    class="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-void-900/90 border border-void-700 px-3 py-2 text-sm text-red-400"
  >
    {toast}
  </div>
{/if}

{#if mode === 'placing'}
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="new-node-title"
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/50"
  >
    <form
      onsubmit={submitNode}
      class="bg-void-900 border border-void-700 rounded-xl p-6 w-96 max-w-[90vw] flex flex-col gap-4 text-sm text-slate-300"
    >
      <h2 id="new-node-title" class="text-slate-100 font-semibold">New node</h2>
      {#if modalError}<p class="text-red-400">{modalError}</p>{/if}
      <label class="flex flex-col gap-1">
        Name
        <input bind:value={modalName} maxlength="60" required class="rounded bg-void-800 border border-void-700 px-2 py-1 text-slate-100" />
      </label>
      <fieldset class="flex gap-4">
        <legend class="sr-only">Type</legend>
        <label><input type="radio" bind:group={modalType} value="page" class="accent-violet-500" /> Page</label>
        <label><input type="radio" bind:group={modalType} value="category" class="accent-violet-500" /> Category</label>
      </fieldset>
      {#if modalType === 'page'}
        <label class="flex flex-col gap-1">
          Text (markdown, optional)
          <textarea bind:value={modalText} maxlength="2000" rows="5" class="rounded bg-void-800 border border-void-700 px-2 py-1 text-slate-100"
          ></textarea>
        </label>
      {/if}
      <label class="flex flex-col gap-1">
        Your name (optional)
        <input bind:value={modalAuthor} maxlength="40" placeholder="anonymous" class="rounded bg-void-800 border border-void-700 px-2 py-1 text-slate-100" />
      </label>
      <div class="flex justify-end gap-3">
        <button type="button" onclick={() => (mode = 'view')} class="rounded bg-void-800 border border-void-700 px-3 py-1 hover:border-violet-500">
          Cancel
        </button>
        <button type="submit" disabled={submitting} class="rounded bg-violet-600 px-3 py-1 text-white hover:bg-violet-500 disabled:opacity-50">
          Create
        </button>
      </div>
    </form>
  </div>
{/if}

{#if panel}
  <aside class="fixed right-0 top-0 h-full w-72 z-20 bg-void-900/95 border-l border-void-700 flex flex-col p-5 gap-4 overflow-y-auto">
    <div class="flex justify-between items-start gap-2">
      <h2 class="text-slate-100 font-semibold break-words">{panel.name}</h2>
      <button onclick={() => (panel = null)} aria-label="Close" class="text-slate-500 hover:text-slate-200">&times;</button>
    </div>
    <!-- author is plain text, never {@html} -->
    {#if panel.author}<p class="text-slate-400 text-xs">by {panel.author}</p>{/if}
    <!-- text was rendered and sanitized server-side (renderGuestMarkdown) -->
    {#if panel.text}<div class="prose prose-invert prose-sm">{@html panel.text}</div>{/if}
    {#if panel.url}<a href={panel.url} class="text-violet-400 text-sm underline">{panel.urlLabel}</a>{/if}
  </aside>
{/if}
