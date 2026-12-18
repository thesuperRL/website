// State of the layout's twinkling starfield (Starfield.svelte), which stays
// mounted across navigations. Pages drive its zoom for the /graph <-> /about
// transition and its pan from the graph's camera; the component reads both
// every frame.
//
// Zoom is in cycles: each whole unit scales every star layer through one full
// lifetime (see Starfield.svelte), so the field looks the same at every
// integer and a transition can end anywhere without a visible jump. Pan is in
// CSS px, accumulated from camera moves, so it carries over between pages.
export const starfield = { zoom: 0, pan: { x: 0, y: 0 } }

// Users who ask for reduced motion get a still field and no zoom transitions.
export function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Length of the /graph <-> /about zoom, shared so the graph camera, the
// stars, and the solar system move together.
export const ZOOM_MS = 900

// Set by /graph's dive right before it navigates, read once by /about: a
// dive lands inside an already running solar system, so its planets start in
// place instead of emerging from the sun.
export const arrival = { byDive: false }

// Shooting stars, in CSS px of the viewport; Starfield.svelte draws and
// retires them. Each flies in from off screen, through its point, and off
// the far side.
export interface ShootingStar {
  x0: number // where it starts, off screen
  y0: number
  dx: number // unit direction
  dy: number
  len: number // path length, start to off screen
  start: number // performance.now() when it sets off
  alpha: number // brightness, random per star
}
export const shootingStars: ShootingStar[] = []
export const SHOOTING_SPEED = 1.4 // CSS px per ms
export const SHOOTING_TAIL = 60 // CSS px
// Chance a summoned star brings a meteor shower: more stars on the same
// heading, through random points of the screen, staggered over a moment.
const SHOWER_CHANCE = 0.06
const SHOWER_MIN = 8
const SHOWER_MAX = 16
const SHOWER_SPREAD_MS = 1800

// Distance from (x, y), inside the w x h screen, to its edge along (dx, dy).
function toEdge(x: number, y: number, dx: number, dy: number, w: number, h: number): number {
  const tx = dx > 0 ? (w - x) / dx : dx < 0 ? -x / dx : Infinity
  const ty = dy > 0 ? (h - y) / dy : dy < 0 ? -y / dy : Infinity
  return Math.min(tx, ty)
}

function launch(x: number, y: number, dx: number, dy: number, start: number) {
  const w = innerWidth
  const h = innerHeight
  const back = toEdge(x, y, -dx, -dy, w, h) + SHOOTING_TAIL
  const ahead = toEdge(x, y, dx, dy, w, h) + SHOOTING_TAIL
  shootingStars.push({ x0: x - dx * back, y0: y - dy * back, dx, dy, len: back + ahead, start, alpha: 0.35 + Math.random() * 0.65 })
}

// Summons a shooting star from a random direction through viewport point
// (x, y); now and then a meteor shower comes with it. Skipped under reduced
// motion, where the sky is still.
export function shootingStar(x: number, y: number) {
  if (reducedMotion()) return
  const a = Math.random() * Math.PI * 2
  const dx = Math.cos(a)
  const dy = Math.sin(a)
  const now = performance.now()
  launch(x, y, dx, dy, now)
  if (Math.random() >= SHOWER_CHANCE) return
  const n = SHOWER_MIN + Math.floor(Math.random() * (SHOWER_MAX - SHOWER_MIN + 1))
  for (let i = 0; i < n; i++) {
    launch(Math.random() * innerWidth, Math.random() * innerHeight, dx, dy, now + Math.random() * SHOWER_SPREAD_MS)
  }
}

let anim = 0
let settle: (() => void) | null = null

// Moves the zoom by `delta` cycles (positive flies inward) over `ms`, easing
// in and out. Resolves when it lands. A newer call takes over a running one,
// which resolves at once so nothing awaiting it is left hanging.
export function zoomStars(delta: number, ms: number): Promise<void> {
  cancelAnimationFrame(anim)
  settle?.()
  const { promise, resolve } = Promise.withResolvers<void>()
  settle = resolve
  const from = starfield.zoom
  const start = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms)
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    starfield.zoom = from + delta * eased
    if (t < 1) {
      anim = requestAnimationFrame(step)
      return
    }
    settle = null
    resolve()
  }
  anim = requestAnimationFrame(step)
  return promise
}
