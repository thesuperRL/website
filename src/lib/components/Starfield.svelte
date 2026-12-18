<script lang="ts">
  import { onMount } from 'svelte'
  import { reducedMotion, starfield } from '#lib/starfield.ts'

  // One star pixel is PIXEL CSS px: the canvas is drawn at low resolution and
  // scaled up with `image-rendering: pixelated`, which is what makes the stars
  // pixel art, and keeps each frame cheap.
  const PIXEL = 2
  // Infinite zoom: LAYERS copies of the sky, each scaled by 2^(SPAN * (f - 1/2))
  // where f = frac(zoom + i / LAYERS) runs 0..1 over a layer's life. A layer
  // fades in small, grows, and fades out large while the next is already on
  // its way, so zooming any distance never runs out of stars and every
  // integer zoom looks identical.
  const LAYERS = 3
  const SPAN = 2
  const STARS_PER_LAYER = 700
  const COLORS = ['#ffffff', '#ffffff', '#ffffff', '#cfe0ff', '#fff2c7', '#ffd6e8', '#c9fbff']

  interface Star {
    x: number // -1..1, scaled by the layer's extent at draw time
    y: number
    size: number // 1 dot, 2 plus, 3 long plus
    color: string
    speed: number // twinkle, radians per ms
    phase: number
  }

  // Seeded (mulberry32) so the sky is the same on every load.
  function rng(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  let canvas: HTMLCanvasElement

  onMount(() => {
    const ctx = canvas.getContext('2d')!
    const rand = rng(1977)
    const layers: Star[][] = Array.from({ length: LAYERS }, () =>
      Array.from({ length: STARS_PER_LAYER }, (): Star => {
        const r = rand()
        return {
          x: rand() * 2 - 1,
          y: rand() * 2 - 1,
          size: r < 0.8 ? 1 : r < 0.96 ? 2 : 3,
          color: COLORS[Math.floor(rand() * COLORS.length)],
          speed: 0.0008 + rand() * 0.0025,
          phase: rand() * Math.PI * 2
        }
      })
    )
    const still = reducedMotion()

    function resize() {
      canvas.width = Math.ceil(innerWidth / PIXEL)
      canvas.height = Math.ceil(innerHeight / PIXEL)
      if (still) draw(0)
    }

    function dot(x: number, y: number, alpha: number) {
      ctx.globalAlpha = alpha
      ctx.fillRect(x, y, 1, 1)
    }

    function draw(now: number) {
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)
      const cx = w / 2
      const cy = h / 2
      // At a layer's smallest scale its square still reaches the corners.
      const extent = Math.hypot(cx, cy) * 2 ** (SPAN / 2)
      for (let i = 0; i < LAYERS; i++) {
        const f = (((starfield.zoom + i / LAYERS) % 1) + 1) % 1
        const scale = 2 ** (SPAN * (f - 0.5))
        const fade = Math.sin(Math.PI * f)
        // Stars of a layer that has grown past its resting size read as near.
        const grow = scale > 1.4 ? 1 : 0
        for (const s of layers[i]) {
          const x = Math.round(cx + s.x * extent * scale)
          const y = Math.round(cy + s.y * extent * scale)
          if (x < -2 || y < -2 || x > w + 2 || y > h + 2) continue
          const a = fade * (still ? 0.8 : 0.55 + 0.45 * Math.sin(now * s.speed + s.phase))
          const size = Math.min(3, s.size + grow)
          ctx.fillStyle = s.color
          dot(x, y, a)
          for (let arm = 1; arm < size; arm++) {
            const armA = a * 0.5 ** arm
            dot(x - arm, y, armA)
            dot(x + arm, y, armA)
            dot(x, y - arm, armA)
            dot(x, y + arm, armA)
          }
        }
      }
      ctx.globalAlpha = 1
    }

    resize()
    addEventListener('resize', resize)
    // requestAnimationFrame already stops in hidden tabs, so the twinkle costs
    // nothing while the page is not visible.
    let raf = 0
    const loop = (now: number) => {
      draw(now)
      raf = requestAnimationFrame(loop)
    }
    if (!still) raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
    }
  })
</script>

<!-- Behind everything and never a click target, so graph drags and clicks
     land on the force-graph canvas above it. -->
<canvas
  bind:this={canvas}
  class="fixed inset-0 -z-10 w-screen h-screen pointer-events-none"
  style="image-rendering: pixelated"
  aria-hidden="true"
></canvas>
