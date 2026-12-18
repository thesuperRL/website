import type { GraphLink, GraphNode } from '#lib/types.ts'
import { hash, pixelDisc, SHADE_DARKEN } from '#lib/pixel.ts'

// Canvas painting for Graph.svelte (/graph); its visitor spaceships are
// painted by ships.svelte.ts. The site is a pixel-art galaxy: pages are
// twinkling stars, categories are planets, edges are faint dotted trails that
// a comet runs down from parent to child.

// Transparent, so the layout's starfield shows through the graph canvas.
export const BG = 'rgba(0,0,0,0)'

export const NODE_COLOR: Record<GraphNode['type'], string> = {
  root: '#ffffff',
  category: '#7c4dff',
  page: '#94a3b8'
}

export const LABEL_COLOR: Record<GraphNode['type'], string> = {
  root: '#05071a',
  category: '#e2e8f0',
  page: '#94a3b8'
}

// CrlNode on /about is a 64px (w-16) disc. The graph's CRL (a pixel solar
// system) is painted at that screen size at every zoom by dividing by the
// canvas scale, so the two read as the same node. nodeR('root') only sizes
// its collision radius now.
export const ROOT_SCREEN_R = 32

// Drawn radius of a node, which the layout's collision radius is built on:
// the pixel sprites fill exactly this circle, so forces tuned against it
// still hold.
export function nodeR(type: GraphNode['type']): number {
  if (type === 'root') return 23
  if (type === 'category') return 16
  return 7
}

// Font the painter uses for node labels, at scale 1.
const LABEL_FONT = '10px Inter, sans-serif'

// Labels are truncated, so the drawn string is what collision has to reason
// about, not the full title.
export function labelFor(n: GraphNode): string {
  return n.name.length > 22 ? n.name.slice(0, 20) + '\u2026' : n.name
}

// Half the drawn width of a label, in world units at scale 1. Measured once
// per distinct string on a throwaway 2D context; the canvas is created
// lazily because this module is also evaluated during SSR.
let measureCtx: CanvasRenderingContext2D | null = null
const labelHalfWidths = new Map<string, number>()
export function labelHalfWidth(label: string): number {
  const cached = labelHalfWidths.get(label)
  if (cached !== undefined) return cached
  measureCtx ??= document.createElement('canvas').getContext('2d')
  if (!measureCtx) return 0
  measureCtx.font = LABEL_FONT
  const half = measureCtx.measureText(label).width / 2
  labelHalfWidths.set(label, half)
  return half
}

// Collision radius. A plain circle around the dot is not enough: the label
// is drawn centred underneath, so what actually collides is a box roughly
// one label wide. Sizing the circle to the label's half-width separates
// neighbours horizontally, which is the direction labels overlap in, and
// costs far less spread than raising the radius for every node uniformly.
// The root draws its label inside the circle, so it only needs the dot.
export const collideR = (n: GraphNode) =>
  n.type === 'root' ? nodeR('root') + 8 : Math.max(nodeR(n.type) + 8, labelHalfWidth(labelFor(n)) + 4)

// -------------------------------------------------------------------------
// Pixel grid
// -------------------------------------------------------------------------

// One art pixel of a comet or edge trail, in CSS px.
const ART_PX = 2

// Runs `draw` with the canvas transform reset to raw device pixels, handing
// it the world -> device mapping and how many device px one world unit is.
// Sprites snap every pixel to the device grid this way; drawn at fractional
// world coordinates their edges would blur, which reads as anything but
// pixel art.
function deviceSpace(
  ctx: CanvasRenderingContext2D,
  draw: (toX: (x: number) => number, toY: (y: number) => number, k: number) => void
) {
  const m = ctx.getTransform()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = false
  draw((x) => Math.round(m.a * x + m.e), (y) => Math.round(m.d * y + m.f), m.a)
  ctx.restore()
}

// -------------------------------------------------------------------------
// Node images
// -------------------------------------------------------------------------

// One decoded image per distinct URL, shared by every node that uses it.
// Filled from onMount (browser only); URLs are already resolved server-side.
export const images = new Map<string, HTMLImageElement>()

function loadedImage(url: string | undefined): HTMLImageElement | null {
  const img = url ? images.get(url) : undefined
  return img && img.complete && img.naturalWidth > 0 ? img : null
}

// Paint the image for `url` into the circle (x, y, r), centre-cropped to a
// square so it covers the circle like CSS `object-fit: cover`. Only CRL's
// photo is drawn this way, smooth: a pixelated face would not read.
function paintImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, r: number) {
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  const sx = (img.naturalWidth - side) / 2
  const sy = (img.naturalHeight - side) / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.clip()
  ctx.drawImage(img, sx, sy, side, side, x - r, y - r, 2 * r, 2 * r)
  ctx.restore()
}

// -------------------------------------------------------------------------
// Planets (categories, and pages that set an image)
// -------------------------------------------------------------------------

const PLANET_CELLS = 14
const planets = new Map<string, HTMLCanvasElement>()

// A planet as a PLANET_CELLS-square sprite: the node's image (or a flat
// colour) shrunk to one colour per cell, cut to a pixel disc and shaded from
// the upper left. Built once per image or colour; every frame then blits it.
function planetSprite(key: string, fill: HTMLImageElement | string): HTMLCanvasElement {
  const cached = planets.get(key)
  if (cached) return cached
  const n = PLANET_CELLS
  const c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d')!
  if (typeof fill === 'string') {
    g.fillStyle = fill
    g.fillRect(0, 0, n, n)
  } else {
    const side = Math.min(fill.naturalWidth, fill.naturalHeight)
    g.imageSmoothingQuality = 'high'
    g.drawImage(fill, (fill.naturalWidth - side) / 2, (fill.naturalHeight - side) / 2, side, side, 0, 0, n, n)
  }
  pixelDisc(n).forEach((row, y) =>
    row.forEach((shade, x) => {
      if (shade < 0) g.clearRect(x, y, 1, 1)
      else if (shade > 0) {
        g.fillStyle = `rgba(0,0,0,${SHADE_DARKEN[shade]})`
        g.fillRect(x, y, 1, 1)
      }
    })
  )
  planets.set(key, c)
  return c
}

function paintPlanet(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, r: number) {
  deviceSpace(ctx, (toX, toY, k) => {
    // Whole device px per cell, so every cell is the same size.
    const size = Math.max(1, Math.round((2 * r * k) / PLANET_CELLS)) * PLANET_CELLS
    ctx.drawImage(sprite, toX(x) - size / 2, toY(y) - size / 2, size, size)
  })
}

// -------------------------------------------------------------------------
// Stars (pages)
// -------------------------------------------------------------------------

// A four-point sparkle: c core, b body, a tips. The tips twinkle.
const STAR = ['...a...', '...b...', '..bcb..', 'abcccba', '..bcb..', '...b...', '...a...']
const STAR_COLOR: Record<string, string> = { a: '#94a3b8', b: '#cbd5e1', c: '#ffffff' }

function paintStar(ctx: CanvasRenderingContext2D, n: GraphNode, x: number, y: number, r: number) {
  const h = hash(n.id)
  const twinkle = 0.5 + 0.5 * Math.sin(performance.now() * (0.002 + (h % 100) / 40000) + (h % 628) / 100)
  deviceSpace(ctx, (toX, toY, k) => {
    const cell = Math.max(1, Math.round((2 * r * k) / STAR.length))
    const half = (STAR.length * cell) / 2
    const left = toX(x) - half
    const top = toY(y) - half
    STAR.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx]
        if (ch === '.') continue
        ctx.globalAlpha = ch === 'a' ? twinkle : ch === 'b' ? 0.6 + 0.4 * twinkle : 1
        ctx.fillStyle = STAR_COLOR[ch]
        ctx.fillRect(left + rx * cell, top + ry * cell, cell, cell)
      }
    })
  })
}

// -------------------------------------------------------------------------
// CRL on the graph: a pixel solar system
// -------------------------------------------------------------------------

// Cells across the sprite; at its resting 64px one cell is 2 CSS px.
const SOLAR_CELLS = 32
const SUN_CELLS = 12
// Sun shades, lit to shadow, indexed like pixelDisc's shade levels.
const SUN_COLORS = ['#fff7c2', '#ffd24d', '#ff9f1c']
// Planets on dotted rings around the sun; ring radius and size in cells.
const SOLAR_PLANETS = [
  { ring: 10, size: 2, color: '#38bdf8', periodMs: 7000, phase: 0.3 },
  { ring: 14.5, size: 3, color: '#f472b6', periodMs: 13000, phase: 2.4 }
]
let solarBase: HTMLCanvasElement | null = null

// The still part, rings and sun, drawn once at one canvas px per cell.
function solarBaseSprite(): HTMLCanvasElement {
  if (solarBase) return solarBase
  const c = document.createElement('canvas')
  c.width = c.height = SOLAR_CELLS
  const g = c.getContext('2d')!
  const mid = SOLAR_CELLS / 2
  g.fillStyle = 'rgba(148,163,184,0.45)'
  for (const { ring } of SOLAR_PLANETS) {
    // Every other cell round the circle: a dotted orbit.
    const steps = Math.round(2 * Math.PI * ring)
    for (let i = 0; i < steps; i += 2) {
      const a = (i / steps) * 2 * Math.PI
      g.fillRect(Math.floor(mid + ring * Math.cos(a)), Math.floor(mid + ring * Math.sin(a)), 1, 1)
    }
  }
  pixelDisc(SUN_CELLS).forEach((row, y) =>
    row.forEach((shade, x) => {
      if (shade < 0) return
      g.fillStyle = SUN_COLORS[shade]
      g.fillRect(mid - SUN_CELLS / 2 + x, mid - SUN_CELLS / 2 + y, 1, 1)
    })
  )
  solarBase = c
  return c
}

// Rings and sun blitted from the cached sprite, planets placed each frame.
// Keeps whatever globalAlpha the caller set, which the dive fades.
function paintSolarSystem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const alpha = ctx.globalAlpha
  const now = performance.now()
  deviceSpace(ctx, (toX, toY, k) => {
    const cell = Math.max(1, Math.round((2 * r * k) / SOLAR_CELLS))
    const left = toX(x) - (SOLAR_CELLS * cell) / 2
    const top = toY(y) - (SOLAR_CELLS * cell) / 2
    ctx.globalAlpha = alpha
    ctx.drawImage(solarBaseSprite(), left, top, SOLAR_CELLS * cell, SOLAR_CELLS * cell)
    for (const p of SOLAR_PLANETS) {
      const a = (now / p.periodMs) * 2 * Math.PI + p.phase
      const px = left + Math.round(SOLAR_CELLS / 2 + p.ring * Math.cos(a) - p.size / 2) * cell
      const py = top + Math.round(SOLAR_CELLS / 2 + p.ring * Math.sin(a) - p.size / 2) * cell
      ctx.fillStyle = p.color
      if (p.size < 3) ctx.fillRect(px, py, p.size * cell, p.size * cell)
      else {
        // A plus, not a square: at 3 cells that is what reads as round.
        ctx.fillRect(px + cell, py, cell, 3 * cell)
        ctx.fillRect(px, py + cell, 3 * cell, cell)
      }
    }
  })
}

// -------------------------------------------------------------------------
// Canvas node painter
// -------------------------------------------------------------------------

export function paintLabel(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number, r: number) {
  ctx.font = `${Math.max(3, 10 / scale)}px Inter, sans-serif`
  ctx.textAlign = 'center'
  ctx.fillStyle = LABEL_COLOR[n.type]
  ctx.textBaseline = 'top'
  ctx.fillText(labelFor(n), n.x ?? 0, (n.y ?? 0) + r + 2)
}

// `rootGrow` scales CRL past its constant screen size, for the dive into it
// on the way to /about.
export function paintNode(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number, rootGrow = 1) {
  const x = n.x ?? 0
  const y = n.y ?? 0
  if (!isFinite(x) || !isFinite(y)) return
  if (n.type === 'root') {
    const r = (ROOT_SCREEN_R * rootGrow) / scale
    // Glow, warm like the sun at the centre of the sprite.
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5)
    grd.addColorStop(0, 'rgba(255,190,80,0.28)')
    grd.addColorStop(1, 'rgba(255,190,80,0)')
    ctx.beginPath()
    ctx.arc(x, y, r * 2.5, 0, 2 * Math.PI)
    ctx.fillStyle = grd
    ctx.fill()
    // A configured image (ROOT_IMAGE) replaces the solar system.
    const img = loadedImage(n.image)
    if (img) {
      paintImage(ctx, img, x, y, r)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.strokeStyle = NODE_COLOR.root
      ctx.lineWidth = 1.5 / scale
      ctx.stroke()
      return
    }
    paintSolarSystem(ctx, x, y, r)
    return
  }
  const r = nodeR(n.type)
  const img = loadedImage(n.image)
  if (img) paintPlanet(ctx, planetSprite(`img:${n.image}`, img), x, y, r)
  else if (n.type === 'category') paintPlanet(ctx, planetSprite(`color:${NODE_COLOR.category}`, NODE_COLOR.category), x, y, r)
  else paintStar(ctx, n, x, y, r)
  paintLabel(n, ctx, scale, r)
}

// Slightly enlarged hit area so small nodes are easy to click.
export function paintHitArea(n: GraphNode, color: string, ctx: CanvasRenderingContext2D, scale: number) {
  const x = n.x ?? 0
  const y = n.y ?? 0
  if (!isFinite(x) || !isFinite(y)) return
  ctx.beginPath()
  ctx.arc(x, y, n.type === 'root' ? ROOT_SCREEN_R / scale : nodeR(n.type) + 6, 0, 2 * Math.PI)
  ctx.fillStyle = color
  ctx.fill()
}

// -------------------------------------------------------------------------
// Edges: dotted trail plus a comet now and then, parent -> child
// -------------------------------------------------------------------------

// Time a comet takes to cross its edge, and its tail length in art pixels.
const COMET_TRAVEL_MS = 1200
const COMET_TAIL = 7
// After each run an edge waits a fresh random time in this range before the
// next, so comets never settle into a rhythm or fire together.
const COMET_WAIT_MIN_MS = 1500
const COMET_WAIT_MAX_MS = 8000
// When each edge's next (or current) comet set off, keyed by link object.
const cometStart = new WeakMap<object, number>()

export function paintLink(l: GraphLink, ctx: CanvasRenderingContext2D) {
  // force-graph swaps the ids for the node objects once the link force has
  // initialised; before that there is nothing to place.
  const s = l.source as unknown as GraphNode | string
  const t = l.target as unknown as GraphNode | string
  if (typeof s !== 'object' || typeof t !== 'object') return
  const sx = s.x ?? 0
  const sy = s.y ?? 0
  const dx = (t.x ?? 0) - sx
  const dy = (t.y ?? 0) - sy
  const len = Math.hypot(dx, dy)
  if (!len) return
  const wiki = l.kind === 'wikilink'
  const now = performance.now()
  let start = cometStart.get(l)
  if (start === undefined || now > start + COMET_TRAVEL_MS) {
    // The first wait starts anywhere in the range's span, so a freshly
    // loaded graph does not fire every comet at once either.
    const wait =
      start === undefined
        ? Math.random() * COMET_WAIT_MAX_MS
        : COMET_WAIT_MIN_MS + Math.random() * (COMET_WAIT_MAX_MS - COMET_WAIT_MIN_MS)
    start = now + wait
    cometStart.set(l, start)
  }
  const phase = now - start

  deviceSpace(ctx, (toX, toY, k) => {
    const dpr = devicePixelRatio || 1
    const px = Math.max(1, Math.round(ART_PX * dpr))
    const at = (d: number, size: number, style: string, alpha: number) => {
      ctx.globalAlpha = alpha
      ctx.fillStyle = style
      ctx.fillRect(toX(sx + (dx * d) / len) - size / 2, toY(sy + (dy * d) / len) - size / 2, size, size)
    }
    // Trail: one art pixel every 8 CSS px of screen length.
    const gap = (8 * dpr) / k
    const trail = wiki ? '#a78bfa' : '#94a3b8'
    for (let d = gap / 2; d < len; d += gap) at(d, px, trail, 0.22)
    if (phase < 0 || phase > COMET_TRAVEL_MS) return
    // Comet: a bright head easing toward the child, a fading tail behind it.
    const p = phase / COMET_TRAVEL_MS
    const head = (1 - (1 - p) ** 2) * len
    const spacing = (3 * dpr) / k
    const tail = wiki ? '#c4b5fd' : '#a5b4fc'
    for (let i = COMET_TAIL - 1; i >= 0; i--) {
      const d = head - i * spacing
      if (d < 0) continue
      if (i === 0) at(d, px * 2, '#ffffff', 1)
      else at(d, px, tail, 1 - i / COMET_TAIL)
    }
  })
}

// -------------------------------------------------------------------------
// Ship edges: a comms signal, a dotted green line with a heartbeat blip
// -------------------------------------------------------------------------

// The blip is a small green comet that crosses the edge at a steady
// SIGNAL_SPEED and, at a few random points on the way, jumps up and down
// like a heartbeat; its tail traces the jump. It is slow enough to follow
// the jump by eye. The first signal, as a ship appears, goes from the ship
// to its planet and draws the line out behind it; after that the planet
// sends one now and then, with the same random waits as the comets.
const SIGNAL_SPEED = 0.1 // world units per ms
const SIGNAL_LINE = '#4ade80'
const SIGNAL_HEAD = '#dcfce7'
const SIGNAL_TAIL = '#86efac'
const SIGNAL_TAIL_LEN = 10 // art pixels, one apart
// One heartbeat: sideways offsets in art pixels across BEAT_PX art pixels of
// travel. A small bump, the spike up, the dip, recovery.
const BEAT = [0, 1, 0, -1, 6, -4, 1, 0, 0]
const BEAT_PX = 14
// Each run's start and where along the edge (0..1) its beats fall.
const signalRun = new WeakMap<object, { start: number; beats: number[] }>()

// One to three beats per run, kept off the edge's ends.
function randomBeats(): number[] {
  return Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => 0.15 + Math.random() * 0.7)
}

// How long a signal takes to cross the edge.
export function signalMs(l: GraphLink): number {
  const s = l.source as unknown as GraphNode | string
  const t = l.target as unknown as GraphNode | string
  if (typeof s !== 'object' || typeof t !== 'object') return 0
  return Math.hypot((t.x ?? 0) - (s.x ?? 0), (t.y ?? 0) - (s.y ?? 0)) / SIGNAL_SPEED
}

// `drawOutMs`, while given, is how far (ms) the ship's first signal is on
// its way to the planet; the line exists only between the ship and it.
export function paintSignal(l: GraphLink, ctx: CanvasRenderingContext2D, drawOutMs?: number) {
  const s = l.source as unknown as GraphNode | string
  const t = l.target as unknown as GraphNode | string
  if (typeof s !== 'object' || typeof t !== 'object') return
  const len = Math.hypot((t.x ?? 0) - (s.x ?? 0), (t.y ?? 0) - (s.y ?? 0))
  if (!len) return
  // Measured from where the blip sets off: the ship while drawing out,
  // otherwise the planet (the link's source).
  const fromShip = drawOutMs !== undefined
  const [from, to] = fromShip ? [t, s] : [s, t]
  const ox = from.x ?? 0
  const oy = from.y ?? 0
  const ux = ((to.x ?? 0) - ox) / len
  const uy = ((to.y ?? 0) - oy) / len
  let phase: number
  let beats: number[]
  if (drawOutMs !== undefined) {
    phase = drawOutMs
    // Fixed for the whole draw-out run: two beats from the edge's hash.
    const h = hash(`${s.id}>${t.id}`)
    beats = [0.2 + ((h & 0xff) / 255) * 0.3, 0.55 + (((h >> 8) & 0xff) / 255) * 0.3]
  } else {
    const now = performance.now()
    let run = signalRun.get(l)
    if (!run || now > run.start + len / SIGNAL_SPEED) {
      run = { start: now + COMET_WAIT_MIN_MS + Math.random() * (COMET_WAIT_MAX_MS - COMET_WAIT_MIN_MS), beats: randomBeats() }
      signalRun.set(l, run)
    }
    phase = now - run.start
    beats = run.beats
  }

  deviceSpace(ctx, (toX, toY, k) => {
    const dpr = devicePixelRatio || 1
    const px = Math.max(1, Math.round(ART_PX * dpr))
    const step = (ART_PX * dpr) / k // one art pixel, in world units
    const at = (d: number, side: number, style: string, alpha: number) => {
      ctx.globalAlpha = alpha
      ctx.fillStyle = style
      ctx.fillRect(
        toX(ox + ux * d - uy * side * step) - px / 2,
        toY(oy + uy * d + ux * side * step) - px / 2,
        px,
        px
      )
    }
    const head = Math.min(len, Math.max(0, phase * SIGNAL_SPEED))
    // Line: a pixel every 6 CSS px, only behind the blip while drawing out.
    const gap = (6 * dpr) / k
    const lineEnd = fromShip ? head : len
    for (let d = gap / 2; d < lineEnd; d += gap) at(d, 0, SIGNAL_LINE, 0.35)
    if (phase < 0 || phase * SIGNAL_SPEED > len) return
    // Sideways offset (art px) of the blip's path at distance d: zero except
    // across a beat, where it follows BEAT.
    const side = (d: number) => {
      for (const b of beats) {
        const x = ((d - b * len) / (BEAT_PX * step)) * (BEAT.length - 1)
        if (x < 0 || x >= BEAT.length - 1) continue
        const i = Math.floor(x)
        return Math.round(BEAT[i] + (BEAT[i + 1] - BEAT[i]) * (x - i))
      }
      return 0
    }
    // Tail first, fading behind the head, then the bright head on top.
    for (let i = SIGNAL_TAIL_LEN; i > 0; i--) {
      const d = head - i * step
      if (d >= 0) at(d, side(d), SIGNAL_TAIL, 1 - i / (SIGNAL_TAIL_LEN + 1))
    }
    at(head, side(head), SIGNAL_HEAD, 1)
  })
}
