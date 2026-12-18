<script lang="ts">
  import { onMount } from 'svelte'
  import { reducedMotion, SHOOTING_SPEED, SHOOTING_TAIL, shootingStars, starfield } from '#lib/starfield.ts'
  import { galaxySprite, nebulaSprite } from '#lib/deepSky.ts'
  import { hash } from '#lib/pixel.ts'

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
  // Infinite pan: each layer is an endless plane of unit tiles, generated on
  // demand from a seed hashed from (layer, tile x, tile y), so the sky
  // anywhere is the same on every visit and only tiles in view are ever
  // made. One unit is UNIT_FRAC of the screen's half-diagonal at scale 1.
  const UNIT_FRAC = 2
  const STARS_PER_TILE = 175
  // Layers move PARALLAX of the graph's pan at their resting size, more as
  // they grow, so the sky reads as depth behind the graph.
  const PARALLAX = 0.6
  // Tiles kept before the cache is dropped and rebuilt from what is in view.
  const MAX_TILES = 300
  const COLORS = ['#ffffff', '#ffffff', '#ffffff', '#cfe0ff', '#fff2c7', '#ffd6e8', '#c9fbff']

  interface Star {
    u: number // position in layer units
    v: number
    size: number // 1 dot, 2 plus, 3 long plus
    color: string
    speed: number // twinkle, radians per ms
    phase: number
  }

  interface DeepSky {
    u: number
    v: number
    sprite: HTMLCanvasElement
    size: number // multiplier on the sprite's own size
    alpha: number
  }

  interface Tile {
    stars: Star[]
    deep: DeepSky[]
  }

  // mulberry32: a small seeded generator, one stream per tile.
  function rng(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  // Nebulae and galaxies are drawn from fixed pools made once at mount
  // (a nebula costs a few ms to render, far too much per tile while
  // panning); each placement varies size and brightness. Counts per tile are
  // high because only a fraction of a tile is on screen at once.
  const NEBULA_POOL = 12
  const GALAXY_POOL = 24

  // A tile's stars, then 2-4 nebulae and 3-7 galaxies behind them.
  function makeTile(layer: number, tx: number, ty: number, nebulae: HTMLCanvasElement[], galaxies: HTMLCanvasElement[]): Tile {
    const rand = rng(hash(`${layer},${tx},${ty}`))
    const stars = Array.from({ length: STARS_PER_TILE }, (): Star => {
      const r = rand()
      return {
        u: tx + rand(),
        v: ty + rand(),
        size: r < 0.8 ? 1 : r < 0.96 ? 2 : 3,
        color: COLORS[Math.floor(rand() * COLORS.length)],
        speed: 0.0008 + rand() * 0.0025,
        phase: rand() * Math.PI * 2
      }
    })
    const place = (pool: HTMLCanvasElement[], alpha: number): DeepSky => ({
      u: tx + rand(),
      v: ty + rand(),
      sprite: pool[Math.floor(rand() * pool.length)],
      size: 0.7 + rand() * 0.7,
      alpha: alpha * (0.6 + rand() * 0.4)
    })
    const deep: DeepSky[] = []
    for (let n = 2 + Math.floor(rand() * 3); n > 0; n--) deep.push(place(nebulae, 1))
    for (let n = 3 + Math.floor(rand() * 5); n > 0; n--) deep.push(place(galaxies, 0.9))
    return { stars, deep }
  }

  let canvas: HTMLCanvasElement

  onMount(() => {
    const ctx = canvas.getContext('2d')!
    const still = reducedMotion()
    const tiles = new Map<string, Tile>()
    const poolRand = rng(4242)
    const nebulae = Array.from({ length: NEBULA_POOL }, () => nebulaSprite(poolRand))
    const galaxies = Array.from({ length: GALAXY_POOL }, () => galaxySprite(poolRand))
    const tile = (layer: number, tx: number, ty: number) => {
      const key = `${layer},${tx},${ty}`
      let t = tiles.get(key)
      if (!t) tiles.set(key, (t = makeTile(layer, tx, ty, nebulae, galaxies)))
      return t
    }

    function resize() {
      canvas.width = Math.ceil(innerWidth / PIXEL)
      canvas.height = Math.ceil(innerHeight / PIXEL)
      drawn = ''
    }

    function dot(x: number, y: number, alpha: number) {
      ctx.globalAlpha = alpha
      ctx.fillRect(x, y, 1, 1)
    }

    function draw(now: number) {
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)
      // Resizing the canvas resets this, so it is set every frame.
      ctx.imageSmoothingEnabled = false
      if (tiles.size > MAX_TILES) tiles.clear()
      const cx = w / 2
      const cy = h / 2
      const unit = Math.hypot(cx, cy) * UNIT_FRAC
      // The graph's pan, in canvas px.
      const panX = starfield.pan.x / PIXEL
      const panY = starfield.pan.y / PIXEL
      for (let i = 0; i < LAYERS; i++) {
        const f = (((starfield.zoom + i / LAYERS) % 1) + 1) % 1
        const scale = 2 ** (SPAN * (f - 0.5))
        const fade = Math.sin(Math.PI * f)
        // Stars of a layer that has grown past its resting size read as near.
        const grow = scale > 1.4 ? 1 : 0
        // Layer units at the screen's centre: where the pan has moved it to.
        const ou = -(panX * PARALLAX) / unit
        const ov = -(panY * PARALLAX) / unit
        const toX = (u: number) => Math.round(cx + (u - ou) * unit * scale)
        const toY = (v: number) => Math.round(cy + (v - ov) * unit * scale)
        const halfU = cx / (unit * scale)
        const halfV = cy / (unit * scale)
        const visible: Tile[] = []
        // One tile of margin, for nebulae that hang over a tile edge.
        for (let tx = Math.floor(ou - halfU) - 1; tx <= Math.floor(ou + halfU) + 1; tx++) {
          for (let ty = Math.floor(ov - halfV) - 1; ty <= Math.floor(ov + halfV) + 1; ty++) visible.push(tile(i, tx, ty))
        }
        // Nebulae and galaxies first, so the layer's stars sit over them.
        for (const t of visible) {
          for (const o of t.deep) {
            const sw = Math.round(o.sprite.width * o.size * scale)
            const sh = Math.round(o.sprite.height * o.size * scale)
            const x = toX(o.u) - Math.round(sw / 2)
            const y = toY(o.v) - Math.round(sh / 2)
            if (x > w || y > h || x + sw < 0 || y + sh < 0) continue
            ctx.globalAlpha = fade * o.alpha
            ctx.drawImage(o.sprite, x, y, sw, sh)
          }
        }
        for (const t of visible) {
          for (const s of t.stars) {
            const x = toX(s.u)
            const y = toY(s.v)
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
      }
      // Shooting stars, over every layer: a bright 2x2 head and a tail
      // fading behind it, one canvas pixel per step. Finished ones retire.
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const m = shootingStars[i]
        const d = (now - m.start) * SHOOTING_SPEED
        if (d > m.len) {
          shootingStars.splice(i, 1)
          continue
        }
        if (d < 0) continue
        const hx = (m.x0 + m.dx * d) / PIXEL
        const hy = (m.y0 + m.dy * d) / PIXEL
        const tail = Math.min(d, SHOOTING_TAIL) / PIXEL
        ctx.fillStyle = '#dbeafe'
        for (let s = 1; s < tail; s++) dot(Math.round(hx - m.dx * s), Math.round(hy - m.dy * s), m.alpha * 0.9 * (1 - s / tail))
        ctx.fillStyle = '#ffffff'
        ctx.globalAlpha = m.alpha
        ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2)
      }
      ctx.globalAlpha = 1
    }

    // Under reduced motion nothing twinkles, so a frame is only drawn when
    // the view actually changed (a resize, a pan, a zoom).
    let drawn = ''
    resize()
    addEventListener('resize', resize)
    // requestAnimationFrame already stops in hidden tabs, so the sky costs
    // nothing while the page is not visible.
    let raf = 0
    const loop = (now: number) => {
      const view = `${starfield.zoom},${starfield.pan.x},${starfield.pan.y}`
      if (!still || view !== drawn) {
        draw(now)
        drawn = view
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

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
