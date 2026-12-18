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
