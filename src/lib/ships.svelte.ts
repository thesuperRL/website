import type { GraphNode, GuestGraph, GuestLink, GuestNode } from '#lib/types.ts'
import { nodeR, paintLabel, ROOT_SCREEN_R } from '#lib/graphPainter.ts'
import { paintShip, shipFor } from '#lib/spaceships.ts'
import { reducedMotion } from '#lib/starfield.ts'

// Visitor spaceships on /graph, behind the "Show spaceships" toggle: the
// guest data, the launch / dock / destroy flow, and the ships' drift and
// explosions. Graph.svelte owns the force-graph instance and asks this for
// what to draw; ShipsUI.svelte renders the overlays from its state.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const isGuest = (id: string) => UUID.test(id)

// Marks the docking UI: the rings on nodes a new ship may dock to.
const GUEST_COLOR = '#f59e0b'

// Ships drift: each one random-walks within WANDER_R (world units) of where
// the simulation put it, nose turning toward where it is heading. The walk is
// an offset added to the simulated position just before each frame paints
// and taken off again right after it, so links, labels and the ship move
// together while the d3 tick, drags and the layout only ever see the
// simulated position.
const WANDER_R = 20
const WANDER_PUSH = 50 // random acceleration, world units / s^2
const WANDER_PULL = 0.8 // spring back toward the simulated position, / s^2
const WANDER_DRAG = 0.8 // velocity lost per second
const TURN_RATE = 3 // how fast the nose swings to the heading, / s

// A destroyed ship's pixel explosion: a white flash, then sparks flying out
// and cooling from white through yellow to red as they fade.
const EXPLOSION_MS = 900
const SPARK_COLORS = ['#ffffff', '#fff7c2', '#ffd24d', '#ff9f1c', '#ef4444']

interface Panel {
  name: string
  author?: string | null
  text?: string | null
}

export class Ships {
  on = $state(false)
  mode: 'view' | 'placing' | 'linking' = $state('view')
  // The ship this visitor just launched; only they can dock it.
  pendingId: string | null = $state(null)
  // Set by a first Done on a ship with no edges; the next one destroys it.
  warnUnattached = $state(false)
  toast: string | null = $state(null)
  panel: Panel | null = $state(null)
  submitting = $state(false)
  form = $state({ name: '', type: 'page' as 'category' | 'page', text: '', author: '', error: '' })

  private guest: GuestGraph = { nodes: [], links: [] }
  private pendingToken: string | null = null
  // A guest category may also dock directly to CRL; a page may not.
  private pendingIsCategory = false
  // World position of the background click that opened the launch form.
  private placeAt = { x: 0, y: 0 }
  private drift = new Map<string, { ox: number; oy: number; vx: number; vy: number; heading: number }>()
  private explosions: { x: number; y: number; start: number; sparks: { a: number; reach: number; size: number }[] }[] = []
  // Whether this frame's drift offsets are applied (and must come off).
  private shifted = false
  private lastFrame = 0

  // Every vault node id (the full tree), to tell docked ships from strays.
  private vaultIds: Set<string>
  // Puts the shown ships on screen again; `at` places a new one.
  private refresh: (at?: { id: string; x: number; y: number }) => void
  // A node as it is on screen right now.
  private nodeAt: (id: string) => GraphNode | undefined

  constructor(
    vaultIds: Set<string>,
    refresh: (at?: { id: string; x: number; y: number }) => void,
    nodeAt: (id: string) => GraphNode | undefined
  ) {
    this.vaultIds = vaultIds
    this.refresh = refresh
    this.nodeAt = nodeAt
  }

  // Fetches the ships. False (with a toast) when the database is unreachable.
  async load(): Promise<boolean> {
    const res = await fetch('/graph/ships').catch(() => null)
    if (!res?.ok) {
      this.flash('Spaceships are unavailable right now')
      return false
    }
    this.guest = (await res.json()) as GuestGraph
    return true
  }

  // A ship is docked while it has an edge to a node of the vault.
  private isAttached(id: string): boolean {
    return this.guest.links.some((l) => l.source === id && this.vaultIds.has(l.target))
  }

  // The ships to draw and their edges (stored ship -> parent). Unattached
  // ships are not drawn at all, except the one this visitor is still
  // docking: one whose creator left before drawing an edge, or whose parent
  // left the vault, should not exist.
  shown(): { nodes: GuestNode[]; links: GuestLink[] } {
    const nodes = this.guest.nodes.filter((g) => g.id === this.pendingId || this.isAttached(g.id))
    const ids = new Set(nodes.map((g) => g.id))
    return { nodes, links: this.guest.links.filter((l) => ids.has(l.source) && this.vaultIds.has(l.target)) }
  }

  flash(msg: string) {
    this.toast = msg
    setTimeout(() => (this.toast = null), 2500)
  }

  canLink(n: GraphNode): boolean {
    return (n.type === 'category' && !isGuest(n.id)) || (n.type === 'root' && this.pendingIsCategory)
  }

  startPlacing(at: { x: number; y: number }) {
    this.placeAt = at
    this.mode = 'placing'
  }

  openPanel(n: GraphNode) {
    const g = this.guest.nodes.find((x) => x.id === n.id)
    if (g) this.panel = { name: g.name, author: g.author, text: g.text }
  }

  async submit(e: SubmitEvent) {
    e.preventDefault()
    const f = this.form
    const name = f.name.trim().slice(0, 60)
    if (!name) {
      f.error = 'Name is required'
      return
    }
    const type = f.type
    const author = f.author.trim().slice(0, 40) || null
    this.submitting = true
    const res = await fetch('/graph/ships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, text: type === 'page' ? f.text.slice(0, 2000) : null, author })
    }).catch(() => null)
    this.submitting = false
    if (!res?.ok) {
      f.error = res?.status === 429 ? 'Too many submissions, try again later' : 'Server error'
      return
    }
    // `text` comes back rendered and sanitized; the raw input is never shown.
    const { id, editToken, text } = (await res.json()) as { id: string; editToken: string; text: string | null }
    this.guest.nodes = [...this.guest.nodes, { id, name, type, text, author, created_at: new Date().toISOString() }]
    this.pendingId = id
    this.pendingToken = editToken
    this.pendingIsCategory = type === 'category'
    this.warnUnattached = false
    this.mode = 'view'
    f.name = f.text = f.author = f.error = ''
    this.refresh({ id, ...this.placeAt })
  }

  async link(target: string) {
    const source = this.pendingId
    if (!source || !this.pendingToken) return
    if (this.guest.links.some((l) => l.source === source && l.target === target)) return
    const res = await fetch('/graph/ships/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, target, editToken: this.pendingToken })
    }).catch(() => null)
    if (!res?.ok) {
      this.flash(res?.status === 429 ? 'Too many submissions, try again later' : 'Could not draw that edge')
      return
    }
    this.guest.links = [...this.guest.links, { source, target }]
    this.warnUnattached = false
    this.refresh()
  }

  // Done. A ship may not stay unattached: the first Done only warns, and a
  // second one destroys it, with a little explosion where it was.
  async finish() {
    const id = this.pendingId
    if (id && this.pendingToken && !this.isAttached(id)) {
      if (!this.warnUnattached) {
        this.warnUnattached = true
        return
      }
      const res = await fetch('/graph/ships', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, editToken: this.pendingToken })
      }).catch(() => null)
      if (!res?.ok) {
        this.flash(res?.status === 429 ? 'Too many submissions, try again later' : 'Could not destroy that ship')
        return
      }
      // Drawn where the ship is: frames have already taken the drift off, so
      // add it back.
      const n = this.nodeAt(id)
      const d = this.drift.get(id)
      if (n && !reducedMotion()) this.explode((n.x ?? 0) + (d?.ox ?? 0), (n.y ?? 0) + (d?.oy ?? 0))
      this.guest.nodes = this.guest.nodes.filter((g) => g.id !== id)
      this.drift.delete(id)
    }
    this.pendingId = null
    this.pendingToken = null
    this.warnUnattached = false
    this.mode = 'view'
    this.refresh()
  }

  // ---------------------------------------------------------------------
  // Painting
  // ---------------------------------------------------------------------

  paintShip(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    // A little larger than a vault node of the same type: a ship's
    // silhouette has gaps a disc does not.
    const r = nodeR(n.type) + 3
    ctx.save()
    ctx.translate(n.x ?? 0, n.y ?? 0)
    ctx.rotate(this.drift.get(n.id)?.heading ?? 0)
    paintShip(ctx, shipFor(n.id), 0, 0, 2 * r)
    ctx.restore()
    paintLabel(n, ctx, scale, r)
  }

  // While docking, ring every node the new ship can dock to. CRL is drawn at
  // a constant screen size, so its ring is too.
  paintRing(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number) {
    if (this.mode !== 'linking' || !this.canLink(n)) return
    ctx.beginPath()
    ctx.arc(n.x ?? 0, n.y ?? 0, n.type === 'root' ? (ROOT_SCREEN_R + 6) / scale : 22, 0, 2 * Math.PI)
    ctx.strokeStyle = GUEST_COLOR
    ctx.lineWidth = 2 / scale
    ctx.stroke()
  }

  // onRenderFramePre: step every ship's walk and apply it.
  framePre(nodes: GraphNode[]) {
    const now = performance.now()
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000)
    this.lastFrame = now
    if (!dt || reducedMotion()) return
    for (const n of nodes) {
      if (!isGuest(n.id) || n.x === undefined || n.y === undefined) continue
      let d = this.drift.get(n.id)
      if (!d) this.drift.set(n.id, (d = { ox: 0, oy: 0, vx: 0, vy: 0, heading: 0 }))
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
    this.shifted = true
  }

  // onRenderFramePost: take the walk back off, then draw any explosions over
  // the graph.
  framePost(nodes: GraphNode[], ctx: CanvasRenderingContext2D) {
    if (this.shifted) {
      this.shifted = false
      for (const n of nodes) {
        const d = this.drift.get(n.id)
        if (!d || n.x === undefined || n.y === undefined) continue
        n.x -= d.ox
        n.y -= d.oy
      }
    }
    const now = performance.now()
    this.explosions = this.explosions.filter((e) => now - e.start < EXPLOSION_MS)
    for (const e of this.explosions) {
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

  private explode(x: number, y: number) {
    const sparks = Array.from({ length: 18 }, () => ({
      a: Math.random() * 2 * Math.PI,
      reach: 18 + Math.random() * 26,
      size: 2 + Math.floor(Math.random() * 3)
    }))
    this.explosions.push({ x, y, start: performance.now(), sparks })
  }
}
