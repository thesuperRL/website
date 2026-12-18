// Pixel-art helpers shared by the canvas painters and /about's DOM planets,
// so a planet reads as the same sprite everywhere.

// Shade of each cell of an n x n pixel disc lit from the upper left:
// -1 outside the disc, 0 lit, 1 mid, 2 shadow. Rows top to bottom.
export function pixelDisc(n: number): number[][] {
  return Array.from({ length: n }, (_, row) =>
    Array.from({ length: n }, (_, col) => {
      const x = ((col + 0.5) / n) * 2 - 1
      const y = ((row + 0.5) / n) * 2 - 1
      if (x * x + y * y > 1) return -1
      // Distance from a highlight up and to the left of centre.
      const d = Math.hypot(x + 0.45, y + 0.45)
      return d < 0.65 ? 0 : d < 1.25 ? 1 : 2
    })
  )
}

// How much each shade darkens the planet's own colour or image.
export const SHADE_DARKEN = [0, 0.28, 0.55]

// FNV-1a over a string: a stable per-node number for twinkle phases and
// comet timing, so the sky does not reshuffle between frames or loads.
export function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return h >>> 0
}
