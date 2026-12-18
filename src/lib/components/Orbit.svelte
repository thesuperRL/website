<script lang="ts">
  import { goto } from '$app/navigation'
  import CrlNode from './CrlNode.svelte'
  import { socialLinks } from '#lib/social.ts'
  import { pixelDisc, SHADE_DARKEN } from '#lib/pixel.ts'
  import { arrival, reducedMotion, ZOOM_MS, zoomStars } from '#lib/starfield.ts'

  // A solar system around Ryan's photo: every link is a pixel planet on its
  // own orbit. Radii step outward from the sun, and periods follow Kepler
  // (T proportional to r^1.5) so inner planets lap the outer ones.
  // The first orbit keeps a passing planet clear of the sun's hint text.
  const FIRST_ORBIT = 104
  const ORBIT_STEP = 34
  const INNER_PERIOD_S = 9
  // Every planet is drawn with the same 4px art pixel; sizes vary by how many
  // cells across each one is, so bigger planets get more detail, not blurrier
  // pixels.
  const CELL_PX = 4
  const PLANET_CELLS = [13, 15, 12, 14, 16, 12, 15, 13]
  const PLANET_COLORS = ['#7c4dff', '#38bdf8', '#f59e0b', '#34d399', '#f472b6', '#fb7185', '#a3e635', '#22d3ee']
  // How close (px past a planet's edge) the cursor gets before it stops.
  const NEAR_PX = 40

  // The planet sprite as three SVG paths of unit squares: the whole disc in
  // the planet's colour, then black at rising opacity over the mid and
  // shadow cells. The same disc the graph's planets are cut from.
  function sprite(cells: number) {
    const disc = pixelDisc(cells)
    const path = (keep: (shade: number) => boolean) =>
      disc.flatMap((row, y) => row.flatMap((s, x) => (s >= 0 && keep(s) ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
    return {
      cells,
      body: path(() => true),
      shadows: [1, 2].map((s) => ({ d: path((v) => v === s), opacity: SHADE_DARKEN[s] }))
    }
  }

  const planets = [
    ...socialLinks.map((l) => ({ ...l, about: false })),
    { id: 'about', label: 'About', href: '/', external: false, image: undefined, about: true }
  ].map((p, i) => {
    const radius = FIRST_ORBIT + i * ORBIT_STEP
    const period = INNER_PERIOD_S * (radius / FIRST_ORBIT) ** 1.5
    // Spread the starting angles (golden angle) so planets do not line up;
    // a negative delay starts each orbit part-way round.
    const delay = -(((i * 137.5) % 360) / 360) * period
    const cells = PLANET_CELLS[i % PLANET_CELLS.length]
    return { ...p, radius, period, delay, size: cells * CELL_PX, sprite: sprite(cells), color: PLANET_COLORS[i % PLANET_COLORS.length] }
  })
  const systemSize = 2 * (FIRST_ORBIT + (planets.length - 1) * ORBIT_STEP) + Math.max(...planets.map((p) => p.size)) + 24

  // A planet stops on its orbit while the cursor is near it, so it can be
  // caught and clicked; its spin layer and its upright counter-spin pause
  // together and stay in step.
  const anchors: HTMLAnchorElement[] = []
  let near = $state(planets.map(() => false))
  // Planets emerge from the sun on a normal visit, but not after a dive from
  // /graph, which arrives inside a system already in motion.
  const emerge = !arrival.byDive
  arrival.byDive = false
  function trackCursor(e: PointerEvent) {
    near = anchors.map((a) => {
      const r = a.getBoundingClientRect()
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2))
      return d < r.width / 2 + NEAR_PX
    })
  }

  let w = $state(0)
  let h = $state(0)
  // Shrink the whole system to fit small screens rather than clip outer orbits.
  const fit = $derived(w && h ? Math.min(1, (Math.min(w, h) - 96) / systemSize) : 1)

  // The sun's click: the planets fall into the sun and the stars stream
  // inward, then /graph rises out of CRL, finishing the zoom out.
  let collapsing = $state(false)
  async function toGraph() {
    if (reducedMotion()) return goto('/graph')
    collapsing = true
    await zoomStars(-0.5, ZOOM_MS / 2)
    goto('/graph')
  }
</script>

<!-- Snippet, not a Record<string, Snippet>: markup-declared snippets are not
     addressable from <script> scope. -->
{#snippet icon(id: string)}
  {#if id === 'github'}
    <svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  {:else if id === 'linkedin'}
    <svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  {:else if id.startsWith('resume')}
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="w-5 h-5"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="16" y2="17" />
    </svg>
  {/if}
{/snippet}

<svelte:window bind:innerWidth={w} bind:innerHeight={h} onpointermove={trackCursor} />
<svelte:document onpointerleave={() => (near = planets.map(() => false))} />

<div class="relative" style="width: {systemSize}px; height: {systemSize}px; transform: scale({fit})">
  <!-- Orbits and planets: one spinning layer per planet, its own period. -->
  <div
    class="absolute inset-0 transition-all ease-in"
    style="transition-duration: {ZOOM_MS / 2}ms; {collapsing ? 'transform: scale(0.05); opacity: 0' : ''}"
  >
    {#each planets as p, i (p.id)}
      <div
        class="absolute rounded-full border border-dashed border-slate-500/20 pointer-events-none"
        style="width: {2 * p.radius}px; height: {2 * p.radius}px; left: calc(50% - {p.radius}px); top: calc(50% - {p.radius}px)"
      ></div>
      <div
        class="absolute inset-0 pointer-events-none"
        style="animation: orbit-spin {p.period}s linear {p.delay}s infinite; animation-play-state: {near[i] ? 'paused' : 'running'}"
      >
        <!-- data-sveltekit-reload: the non-external entries are static files
             (the resume PDFs). Left to the client router, a click would be
             routed to [...path], find no vault note, and show the 404 page.
             Not for About, which is a real route. -->
        <a
          bind:this={anchors[i]}
          href={p.href}
          target={p.external ? '_blank' : undefined}
          rel={p.external ? 'noopener noreferrer' : undefined}
          data-sveltekit-reload={p.about ? undefined : true}
          aria-label={p.label}
          class="group absolute pointer-events-auto flex items-center justify-center text-white"
          style="width: {p.size}px; height: {p.size}px; left: 50%; top: calc(50% - {p.radius}px); animation: counter-spin {p.period}s linear {p.delay}s infinite{emerge ? ', orbit-emerge 700ms cubic-bezier(0.33, 1, 0.68, 1)' : ''}; animation-play-state: {near[i] ? 'paused' : 'running'}"
        >
          <svg viewBox="0 0 {p.sprite.cells} {p.sprite.cells}" class="absolute inset-0 w-full h-full" shape-rendering="crispEdges" aria-hidden="true">
            <path d={p.sprite.body} fill={p.color} />
            {#each p.sprite.shadows as s (s.opacity)}
              <path d={s.d} fill="#000" fill-opacity={s.opacity} />
            {/each}
          </svg>
          <span class="relative drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] transition-transform group-hover:scale-110">
            {#if p.about}
              <svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5" aria-hidden="true">
                <path d="M12 12c2.7 0 4-1.8 4-4s-1.3-4-4-4-4 1.8-4 4 1.3 4 4 4zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z" />
              </svg>
            {:else if p.image}
              <!-- Logos are single-colour SVGs used as a mask over currentColor,
                   so they take the planet's text colour like the inline icons. -->
              <span
                class="block w-5 h-5 bg-current"
                style="-webkit-mask: url({p.image}) center / contain no-repeat; mask: url({p.image}) center / contain no-repeat"
                aria-hidden="true"
              ></span>
            {:else}
              {@render icon(p.id)}
            {/if}
          </span>
          <span
            class="absolute top-full mt-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-medium text-slate-300 group-hover:text-white"
          >
            {p.label}
          </span>
        </a>
      </div>
    {/each}
  </div>

  <!-- The sun: above the orbits, pointer-events isolated so orbit clicks pass through.
       Fades in, taking over from /graph's CRL, which fades out at the end of the dive. -->
  <div class="absolute inset-0 flex items-center justify-center z-10 pointer-events-none animate-fade-in">
    <!-- flex: no inline baseline gap under the button, so top-full is the disc's bottom edge. -->
    <div class="pointer-events-auto relative flex">
      <CrlNode onclick={toGraph} />
      <!-- Below the disc without shifting it off centre; the same hint /graph paints under its CRL.
           mt-1 makes the glyph gap match the canvas one (measured: 7px from disc to glyph top on both). -->
      <span
        class="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap text-xs leading-none text-slate-500 pointer-events-none"
      >
        Click to go to Graph
      </span>
    </div>
  </div>
</div>
