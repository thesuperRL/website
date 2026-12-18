// Procedural pixel-art deep-sky objects for the starfield (Starfield.svelte):
// nebulae and galaxies, each rendered once into a small offscreen canvas at
// the starfield's own low resolution, then blitted (scaled with smoothing
// off) every frame. All randomness comes from the caller's seeded `rand`, so
// the sky is the same on every load. Browser only: call from onMount.

type Rand = () => number

// Each nebula blends two colours, dim to bright, all on the warm side of the
// wheel: pink-purple, red-orange, magenta-violet.
const NEBULA_PALETTES = [
  ['#7e22ce', '#f472b6'],
  ['#b91c1c', '#fb923c'],
  ['#86198f', '#e879f9'],
  ['#9d174d', '#fdba74'],
  ['#6d28d9', '#fb7185']
]
// Alpha steps a nebula is quantised to: banding, not gradients, is what
// makes it read as pixel art. Kept low so it stays behind the stars.
const NEBULA_ALPHA = [0, 0.07, 0.14, 0.22, 0.32]
// 4x4 ordered (Bayer) dither, so the steps break up into a pixel pattern.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

// A cloud: a handful of soft overlapping blobs, faded toward the edge,
// quantised to a few dithered alpha steps and tinted along a two-colour ramp.
export function nebulaSprite(rand: Rand): HTMLCanvasElement {
  const size = 64 + Math.floor(rand() * 56)
  const [lo, hi] = NEBULA_PALETTES[Math.floor(rand() * NEBULA_PALETTES.length)].map(hex)
  const blobs = Array.from({ length: 6 + Math.floor(rand() * 5) }, () => ({
    x: 0.25 + rand() * 0.5,
    y: 0.25 + rand() * 0.5,
    r: 0.1 + rand() * 0.18
  }))
  const [c, g] = canvasOf(size, size)
  const img = g.createImageData(size, size)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size
      const v = (py + 0.5) / size
      let d = 0
      for (const b of blobs) d += Math.exp(-((u - b.x) ** 2 + (v - b.y) ** 2) / (b.r * b.r))
      const edge = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2)
      const density = Math.min(1, d * 0.5) * edge
      const step = Math.min(NEBULA_ALPHA.length - 1, Math.floor(density * (NEBULA_ALPHA.length - 1) + BAYER[(py % 4) * 4 + (px % 4)]))
      if (step === 0) continue
      const t = step / (NEBULA_ALPHA.length - 1)
      const i = (py * size + px) * 4
      img.data[i] = lo[0] + (hi[0] - lo[0]) * t
      img.data[i + 1] = lo[1] + (hi[1] - lo[1]) * t
      img.data[i + 2] = lo[2] + (hi[2] - lo[2]) * t
      img.data[i + 3] = NEBULA_ALPHA[step] * 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

// Arm colours, from the same warm range as the nebulae.
const ARM_COLORS = ['#f0abfc', '#c084fc', '#fb7185', '#fdba74', '#f87171']

// A galaxy, tilted and turned at random: usually a spiral (two or three
// arms of scattered pixels winding out from a bright core), sometimes an
// elliptical (a soft ball of pixels thinning outward).
export function galaxySprite(rand: Rand): HTMLCanvasElement {
  const size = 22 + Math.floor(rand() * 18)
  const [c, g] = canvasOf(size, size)
  const mid = size / 2
  const tilt = 0.35 + rand() * 0.6 // seen edge-on (small) to face-on (1)
  const turn = rand() * Math.PI
  const arm = ARM_COLORS[Math.floor(rand() * ARM_COLORS.length)]
  const plot = (r: number, a: number, color: string, alpha: number) => {
    const x = r * Math.cos(a)
    const y = r * Math.sin(a) * tilt
    g.globalAlpha = alpha
    g.fillStyle = color
    g.fillRect(
      Math.round(mid + x * Math.cos(turn) - y * Math.sin(turn)),
      Math.round(mid + x * Math.sin(turn) + y * Math.cos(turn)),
      1,
      1
    )
  }
  if (rand() < 0.75) {
    const arms = rand() < 0.6 ? 2 : 3
    for (let k = 0; k < 260; k++) {
      const t = rand()
      const a = ((k % arms) * 2 * Math.PI) / arms + t * 3.4 * Math.PI + (rand() - 0.5) * 0.5
      plot(t * size * 0.46, a, t < 0.25 ? '#fff6d6' : arm, 0.9 - t * 0.6)
    }
  } else {
    for (let k = 0; k < 200; k++) {
      // Two uniforms averaged pile up toward the middle: a dense core.
      const t = Math.abs(rand() + rand() - 1)
      plot(t * size * 0.45, rand() * 2 * Math.PI, t < 0.3 ? '#fff6d6' : '#f9a8d4', 0.85 - t * 0.6)
    }
  }
  // Core: a bright plus.
  g.globalAlpha = 1
  g.fillStyle = '#ffffff'
  g.fillRect(Math.round(mid), Math.round(mid) - 1, 1, 3)
  g.fillRect(Math.round(mid) - 1, Math.round(mid), 3, 1)
  return c
}
