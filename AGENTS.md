# Repository Guidelines

## Project Overview

Ryan Li's personal portfolio website. The index (`/`) is an academic-homepage-style profile with corner buttons to the graph and the about page. `/graph` renders a full-screen force-directed knowledge graph (`force-graph` + `d3-force`) where the CRL root node is the center and vault categories and pages orbit around it. Clicking nodes routes to category listing or post pages. The `/about` page shows a CSS-animated social-link orbit. Content comes from a co-located Obsidian vault (`website-slash-blog/`) with no database or CMS: the SvelteKit app reads `.md` files per request via `src/lib/server/vault.ts`.

Stack: SvelteKit 3 (`@sveltejs/adapter-node`), Svelte 5 (runes), Vite 8, TypeScript strict, Tailwind CSS v3, gray-matter, a server-side `unified` markdown pipeline (remark/rehype + KaTeX + highlight.js), d3-force 3, force-graph 1.

---

## Architecture & Data Flow

```
website-slash-blog/          <- Obsidian vault (CMS source of truth)
       |
       v  (fs reads, gray-matter parse)
src/lib/server/vault.ts      <- only data layer; all vault reads live here
       |                        (server-only: SvelteKit rejects client imports)
       +-> +page.server.ts    <- load functions; run on every request
       |         |
       |         v  (serialised payload)
       |   +page.svelte       <- SSR + hydrate
       |         |
       |         v
       |   src/lib/components <- Graph, Orbit, CrlNode, LinkCard
       |
       +-> src/lib/types.ts   <- import-free shared types; safe on the client
```

### Data Flow

1. `getCategories()` reads the vault as a folder tree: each top-level folder is a `CategoryInfo` whose `children` are its subfolders, recursively, and whose `files` are the notes directly inside it. Every category and file carries its site `url`, which mirrors the folder path.
2. The graph's `src/routes/graph/+page.server.ts` calls `buildGraphData(getCategories())`, which returns the hierarchy as structure only: nodes plus parent-to-child links, no positions.
3. `<Graph>` imports `force-graph` dynamically inside `onMount` (browser-only canvas; the analog of `next/dynamic` with `ssr: false`) and mounts it into a `bind:this` div. It builds the view on screen (contracted or full, see Graph Contraction), seeds it, and settles it with an Obsidian-style force set (link springs, repulsion, centring pull, label-aware collision) described under Graph Layout. The root node is pinned at `fx:0, fy:0`. Clicking root routes to `/about`; clicking any other node calls `goto(node.url)`.
4. Every other vault URL goes to the `[...path]` catch-all, whose loader calls `resolvePath()`. A folder path renders a listing (non-empty subfolders first, then visible notes); a folder path plus a note slug renders the note via `preprocessMarkdown()` + `renderMarkdown()`, injected with `{@html}`. Back links climb one folder at a time, and a top-level category's goes to the graph.
5. Images embedded as `![[file.png]]` in markdown resolve to `/vault-media/...` URLs, served by a rest-parameter route handler with path-traversal protection.

### Route Map

|Route|File|Notes|
|---|---|---|
|`/`|`src/routes/+page.server.ts` / `+page.svelte`|index: profile page; its content (description, TA-ing, courses, hidden publications) is consts at the top of the `.svelte` file; the loader maps course numbers to vault `CMU/Courses` review pages. `<CornerLink>`s: "Go to graph" bottom left, "About" bottom right|
|`/graph`|`src/routes/graph/+page.server.ts` / `+page.svelte`|the graph; server-rendered per request, vault read every time, never touches Postgres. "Show spaceships" toggle (see Guest Graph). `<CornerLink>` "Index" bottom right|
|`/about`|`src/routes/about/+page.svelte`|renders `<Orbit />`. `<CornerLink>` "Index" bottom right|
|`/[...path]`|`src/routes/[...path]/+page.server.ts` / `+page.svelte`|any vault folder (listing) or note (rendered markdown), at any depth: `/cmu/courses`, `/research/paper-notes/gaussian-splatting`. 404s when `resolvePath` finds nothing|
|`/vault-media/[...path]`|`src/routes/vault-media/[...path]/+server.ts`|binary asset proxy|
|`/graph/ships`|`src/routes/graph/ships/+server.ts`|GET the visitor ships (503 when Postgres is unreachable), POST a new one (returns `id` + one-use `editToken`), DELETE one with its token (403 on any mismatch, so ids cannot be probed)|
|`/graph/ships/links`|`src/routes/graph/ships/links/+server.ts`|POST: dock a ship under a vault category or, for a ship category, under CRL (needs the token)|
|any error|`src/routes/+error.svelte`|dark-themed status page|

No route exports `prerender` or `ssr`. That is deliberate: under `adapter-node` the vault must be re-read on every request (parity with the old `export const dynamic = 'force-dynamic'`). Literal segments (`graph`, `about`, `vault-media`) outrank the `[...path]` catch-all, so a top-level vault folder with one of those slugs would be unreachable. Every vault page shows "Back" (to its parent, `resolvePath`'s `parentUrl`) and "Back to graph" side by side; a top-level folder, whose parent is `/graph`, shows only the latter.

### Server vs. Client Boundary

- **Server-only**: everything under `src/lib/server/` (`vault.ts`, `markdown.ts`, `db.ts`, `rateLimit.ts`), `$app/env/private`, and every `+page.server.ts` / `+server.ts`. SvelteKit fails the build if any of it reaches a browser chunk: a build error naming `fs`, `path`, or `node:` in a client chunk means a value import should have been `import type`.
- **Universal**: `src/lib/types.ts` (no imports at all), `src/lib/social.ts`, `src/lib/nodeImages.ts`, `src/lib/graphLayout.ts` (type imports only), `src/lib/graphPainter.ts` (canvas painters and node colours), `src/lib/pixel.ts`, `src/lib/spaceships.ts`, `src/lib/starfield.ts`, `src/lib/ships.svelte.ts` (browser APIs only inside functions, so all are safe to import during SSR).
- **Components**: all four render on the server and hydrate. `Graph.svelte` keeps the canvas library out of SSR by importing it dynamically inside `onMount`.

No global state store. No context. `Graph.svelte` holds the ForceGraph instance in a plain `let`, plus a `flown` flag so the load animation plays once. Everything else is stateless server rendering.

---

## Key Directories

|Path|Purpose|
|---|---|
|`src/routes/`|SvelteKit routes: pages, `load` functions, and the media endpoint|
|`src/lib/components/`|Seven components: `Graph`, `ShipsUI`, `Orbit`, `CrlNode`, `LinkCard`, `CornerLink`, `Starfield`|
|`src/lib/server/`|Server-only modules: `vault.ts` (all vault reads, graph data, preprocessing), `markdown.ts` (unified pipelines), `db.ts` (Postgres, guest graph only), `rateLimit.ts`|
|`src/lib/types.ts`|Shared vault + graph interfaces; imported by both sides|
|`src/lib/social.ts`|`SocialLink` interface + `socialLinks` array (GitHub, Codeberg, ScottyLabs Forgejo, LinkedIn, Research Resume, SWE Resume; the resumes are `static/resume-research.pdf` and `static/resume-swe.pdf`). A link's optional `image` is a single-colour SVG drawn as a mask over the node's text colour|
|`src/lib/nodeImages.ts`|Images for graph nodes that have no frontmatter: `ROOT_IMAGE` (CRL; unset on purpose, so the graph's CRL is the pixel solar system) and `CATEGORY_IMAGES` (keyed by folder path, e.g. `cmu/scottylabs`). `PROFILE_PHOTO` (`static/images/pfp.jpg`) is the index page portrait and the photo inside `CrlNode` (the `/about` sun)|
|`src/app.html`|HTML shell; `<body>` classes, `theme-color`, and the favicon link live here. `static/favicon.svg` is the graph's CRL solar-system sprite frozen at t = 0, written out by hand from `graphPainter.ts`'s `SOLAR_*` constants: regenerate it if those change|
|`src/app.css`|Global CSS: highlight.js + KaTeX stylesheets, Tailwind directives, keyframes, prose overrides|
|`website-slash-blog/`|Obsidian vault; subdirectory = category (except `images/`, which holds that folder's attachments), `.md` file = post|
|`static/`|Files served verbatim at the site root. `static/images/` holds the category node images referenced from `src/lib/nodeImages.ts` and the single-colour orbit logos referenced from `src/lib/social.ts`|

---

## Development Commands

```bash
npm run dev            # Vite dev server with HMR (http://localhost:5173)
npm run build          # Production build -> build/ via adapter-node
npm run start          # node build (http://localhost:3000)
npm run preview        # Vite preview of the production client build
npm run check          # svelte-kit sync && svelte-check: types, a11y, unused CSS
npm run lint:notes     # image placement check, then markdownlint-cli2 on website-slash-blog/**/*.md
npm run format:notes   # move misplaced images, markdownlint-cli2 --fix, then prettier on vault .md files
```

`npm run check` is the single static gate; there is no ESLint and no separate `tsc` step. `svelte-kit sync` runs on install via `prepare` and regenerates `.svelte-kit/`; run `npx svelte-kit sync` by hand if an editor complains about `./$types` or `$app/tsconfig` before the first install.

No pre-commit hooks. Run `npm run check` manually before committing.

---

## Code Conventions & Common Patterns

### TypeScript

- **Strict mode on**, inherited from `$app/tsconfig` (which also sets `verbatimModuleSyntax` and `isolatedModules`).
- No enums; use string literal unions: `type NodeType = 'root' | 'category' | 'page'`.
- Types are co-located with the files that define them, except the shared vault/graph interfaces in `src/lib/types.ts`.
- **Imports use `#lib/...` with the file extension**: `import { resolvePath } from '#lib/server/vault.ts'`, `import Graph from '#lib/components/Graph.svelte'`. `#lib/*` is a Node subpath import declared in `package.json`; SvelteKit 3 removed the old `$lib` alias. Extension-less `#lib/foo` does not type-resolve.
- `$app/*` imports (`$app/navigation`, `$app/state`) are still SvelteKit-provided and need no declaration.

### Svelte 5

- Runes only: `$props()`, `$state`, `$derived`, `$effect`. No `export let`, no stores.
- Event handlers are properties, not directives: `onclick={...}`, `onerror={...}`.
- Repeated markup fragments use `{#snippet}` + `{@render}`. Snippets declared in markup are **not** addressable from `<script>`, so a `Record<string, Snippet>` lookup table does not work; take the key as a snippet parameter instead (see `Orbit.svelte`).
- `$effect` tracks only the state it actually reads. Guard clauses matter: a leading non-reactive condition that short-circuits (e.g. `if (graph && w && h)`) registers no dependencies and the effect never re-runs. Read the reactive values first.
- `onMount` only honours a *synchronous* return value as a cleanup function. An `async` `onMount` must pair with a separate `onDestroy`.

### Styling

- **Tailwind CSS v3.** Custom `void` palette (`void-50` through `void-950`) for the dark theme. Background `void-950 = #05071a` (dark navy). The Tailwind config is not hot-reloaded: restart the dev server after editing it.
- `@tailwindcss/typography` powers `prose prose-invert` on all markdown content pages.
- `tailwind.config.ts` imports the typography plugin as ESM (`import typography from ...`); `require()` does not work under `"type": "module"`.
- `content` is a single glob: `./src/**/*.{html,js,svelte,ts}`.
- CSS custom property `--bg-void` is defined in `src/app.css`.
- Custom Tailwind animations: `page-enter` (0.45s cubic-bezier scale + fade) and `fade-in` (0.3s ease-out).
- Keyframes `orbit-spin`, `counter-spin`, and `page-enter` are defined in `src/app.css`, not in `tailwind.config.ts`.
- `counter-spin` includes `translate(-50%, -50%)` in the transform so counter-rotation does not fight the absolute positioning of orbit children.
- **Buttons are ship viewport buttons**: `.ship-btn` in `src/app.css` (dark console panel, cyan HUD corner brackets via `--hud`, faint scanlines, uppercase label). `.ship-btn-danger` turns the accent red. Toggles are a `<label class="ship-btn">` holding an `sr-only` checkbox followed by a `.ship-led`, which lights green when the box is checked. Used by `CornerLink`, the `/graph` toggles, and the ship UI. It sets no `position`, so utilities like `fixed` still apply.

### Naming

- Components: `PascalCase.svelte`
- Utilities: `camelCase.ts`
- Constants: `SCREAMING_SNAKE_CASE`

### Animation Patterns

No animation library. Page-level motion is CSS keyframes (`orbit-spin`, `counter-spin`, `orbit-emerge`, `page-enter`); the graph's load-time fly-out, the /graph <-> /about zoom, and the starfield are `requestAnimationFrame` loops, and the d3 simulation handles physics settling. All of them are skipped under `prefers-reduced-motion` (`reducedMotion()` in `src/lib/starfield.ts`): the starfield is drawn once, still, and the transitions become plain navigations.

### Galaxy Theme

The site is a pixel-art galaxy. Text stays in Inter; sprites are pixel art.

- **Starfield** (`Starfield.svelte`, mounted in `+layout.svelte` so it survives navigation): a fixed `-z-10`, `pointer-events-none` canvas drawn at half resolution and scaled up with `image-rendering: pixelated`. Stars twinkle. It zooms infinitely: three layers each scale through 4x over one zoom unit and fade in and out, so every integer of `starfield.zoom` looks identical and a transition can stop anywhere. Pages call `zoomStars(delta, ms)`. It also pans infinitely: each layer is an endless plane of unit tiles generated on demand from a seed hashed from (layer, tile x, tile y), so any spot of sky is the same on every visit; the cache is dropped past `MAX_TILES`. `Graph.svelte`'s `onZoom` adds each camera move to `starfield.pan` (CSS px, kept across pages); layers move `PARALLAX` (0.6) of it times their scale, so nearer layers move more. Each tile also holds 2-4 nebulae and 3-7 galaxies (`src/lib/deepSky.ts`: dithered warm-palette clouds and pixel spirals or ellipticals), placed with random size and brightness from pools rendered once at mount, since a nebula takes a few ms to render.
- **Shooting stars**: with ships hidden, clicking empty `/graph` canvas calls `shootingStar(x, y)` (`starfield.ts`): a star of random brightness flies in from off screen on a random heading, through the click, and off the far side. 6% of the time (`SHOWER_CHANCE`) a meteor shower comes with it: 8-16 more on the same heading through random points, staggered over 1.8 s. `Starfield.svelte` draws them over its layers and retires finished ones. Reduced motion skips them.
- **Graph canvases are transparent** (`BG` in `graphPainter.ts`) so the starfield shows through, and they set `autoPauseRedraw(false)`: stars twinkle and comets fly while the layout is still.
- **Vault nodes** (`graphPainter.ts`): pages are four-point pixel stars whose tips twinkle; categories, and pages with an `image:`, are pixel planets (the image shrunk to 14x14 cells, cut to `pixelDisc` and shaded from the upper left). CRL on the graph is a pixel solar system (a shaded sun and two planets circling dotted rings, 32 cells across at 64px); the photo is only `/about`'s sun. Sprites fill exactly `nodeR`, so the collision radius and every tuned force still hold. Sprite pixels are snapped to the device grid (`deviceSpace`), or their edges blur.
- **Edges** are `linkCanvasObject`s: a faint dotted trail plus a pixel comet running parent -> child. After each run an edge waits a fresh random 1.5-8 s before the next, so comets never fall into a rhythm. A ship's edges are a comms signal instead (`paintSignal`): a dotted green line with a small green comet moving at a steady, slow `SIGNAL_SPEED` that jumps up and down like a heartbeat at one to three random points. When the ship appears (radar reveal, or a new dock) its first signal runs from the ship to the planet and draws the line out behind it; after that the planet sends one with the same random waits as the comets.
- **Guest nodes** (visitor spaceships on `/graph`, behind "Show spaceships") are pixel spaceships: 20 presets in `src/lib/spaceships.ts` (bitmaps written as left halves and mirrored), one per node picked by hashing its id. Each sprite is rasterised once into an offscreen canvas and blitted. Covered by `tests/spaceships.test.ts`. Ships drift: a damped random walk within `WANDER_R` (20 world units) of the simulated position, nose turning toward the velocity. The offset is added in `onRenderFramePre` and removed in `onRenderFramePost`, so the d3 tick and drags only ever see the simulated position.
- **/graph <-> /about**: clicking CRL on `/graph` dives the camera into CRL (`DIVE_ZOOM`, `ZOOM_MS`) with the stars zooming in. CRL grows with the camera (`zoomFx` in `Graph.svelte`) while every other node streams off the screen, then fades out over the dive's last 45%, and `/about`'s sun fades in with its planets already on their orbits (the dive sets `arrival.byDive` in `starfield.ts`, which skips `orbit-emerge`; any other visit still has them emerge from the sun). Clicking the sun on `/about` collapses the planets into it with the stars zooming out; `/graph` then rises out of CRL, which shrinks back from dive size to its normal 64px while fading in, instead of flying out. The rise replaces the fly-out only on arrival from `/about` (`afterNavigate`), back button included.
- **/about** (`Orbit.svelte`) is a solar system: each link is a pixel planet (the same `pixelDisc`, as SVG paths, 4px art pixels, 12-16 cells across so sizes vary) on its own orbit (`ORBIT_STEP` apart), with Kepler periods (T proportional to r^1.5). The two resumes (`TWINS`) are twin planets sharing one orbit: a zero-size point on the orbit spins at their centre (`TWIN_R`, `TWIN_PERIOD_S`), and nested counter-spins keep both upright. An orbit pauses while the cursor is within 40px of any of its planets, so they can be caught. The whole system scales down to fit small screens.
- **Songs**: `SongEmbed.svelte` puts a compact Spotify player bottom-left on `/graph` and `/about` (never the index, and never the layout, so leaving a page destroys the player and stops the music). It uses Spotify's iFrame API to call `play()` once the player is ready; browsers only allow that after the visitor has interacted with the site (a click that navigated there counts), so a cold load waits for the play button. Visitors not logged in to Spotify hear a 30 s preview.

### Graph Layout

The layout is settled by the d3 simulation at runtime; no positions are hardcoded. `Graph.svelte` mirrors the four knobs Obsidian's graph view exposes, plus two for a tree rooted at CRL, and every layout change should be made by editing those constants rather than by adding forces:

|Constant|Obsidian equivalent|Effect|
|---|---|---|
|`CENTER_FORCE`|Center force|`forceX(0)` + `forceY(0)` strength, via `CENTER_SCALE`|
|`REPEL_FORCE`|Repel force|`forceManyBody` strength, via `REPEL_SCALE`|
|`LINK_FORCE`|Link force|`forceLink` spring stiffness|
|`LINK_DISTANCE`|Link distance|`forceLink` rest length, in world units; also the seed's ring spacing|
|`DEPTH_FORCE`|(none)|`forceRadial` pulling each *category* toward the ring `depth * LINK_DISTANCE`, so a heavy sub-category is not hauled inside its own parent. Pages are exempt: they must ball up around their category|
|`ROOT_REPEL`|(none)|CRL's charge multiplier, keeping a clear zone so a nearby cluster's links don't run through CRL's glow|

`DEPTH_FORCE` and `ROOT_REPEL` were chosen by measurement, not by eye (see the Testing section for the dev handle). Above about 0.15, `DEPTH_FORCE` added a crossing in the full view; `ROOT_REPEL = 6` is the smallest multiplier that kept every link outside CRL's glow in both views. CRL is drawn at a constant size on screen (`ROOT_SCREEN_R` = 32px, glow 80px) while the simulation works in world units (`nodeR('root')` = 23 still sets its collision radius), so compare link clearance in screen pixels: world clearance times zoom. When retuning any knob, re-measure crossings, category inversions (a category closer to CRL than its parent), link clearance from CRL, and the furthest node, in both the contracted and full views.

Two deliberate departures from Obsidian:

- The CRL root is pinned at `fx:0, fy:0` (set in `buildGraphData`), and world `(0,0)` is the canvas centre, so the graph stays centred without any camera work. `forceCenter` is explicitly removed: it translates the whole graph so its centre of mass lands on the origin, which fights the pin. `forceX`/`forceY` pull each node toward the origin independently, which does not.
- `forceCollide` sizes each node to its *label's* half-width, not its dot radius. Labels are drawn centred underneath the dot, so what actually collides is a box about one label wide; a radius big enough to clear that horizontally is what keeps labels readable without spreading the whole graph.

Seed positions come from `seedRadial` in `src/lib/graphLayout.ts`, run on the client for whichever view is on screen. It is a radial tree: every node owns an angular wedge, its children split that wedge, and each node starts at the middle of its wedge on a ring `LINK_DISTANCE * depth` from CRL. Sibling subtrees never share angle, so the seed has no crossing links. That is what keeps the settled graph crossing-free: force layouts do not penalise crossings and never undo one, so the seed decides. Wedges are sized by the square root of a subtree's page count, because a subtree settles into a roughly round cluster whose radius, and so its angular footprint, grows with the square root of its size; linear wedges leave big clusters an oversized sector and the simulation shuffles small clusters into the gap, which is where crossings formed. Seeds are deterministic, so a view settles identically on every load and between dev and production. Nothing needs regenerating when the vault changes.

### Graph Contraction

A checkbox at the top right ("Contract categories", on by default) switches between two views of the same data. Contracted, `contract()` in `src/lib/graphLayout.ts` re-parents every page onto the top-level category above it and drops every category in between, so CRL has one node per subtree and that node keeps the top-level category's label, image, and URL. It is a pure transform on the link tree (pages are always leaves). Every view is built from fresh copies of the server data, because the simulation mutates what it is given, and goes on screen through `show()`, which reruns the same warmup and fly-out as the first load.

### Graph Load Sequence

1. Forces are configured once, *before* the first `graphData()`, so warmup runs under them rather than d3's defaults. force-graph creates its link force at construction and keeps the settings when links are attached.
2. `show()` sets `d3AlphaMin(0.001)` and hands over the view; `warmupTicks` then settles it synchronously, before the first paint. alphaMin is what ends warmup at convergence: force-graph defaults it to 0, under which alpha never stops anything.
3. The engine then stops on its first frame and `onEngineStop` fires. That first stop per view resets `d3AlphaMin` to 0 (left on, every drag would stop the engine on the frame it starts, since a drag raises `alphaTarget` but the stop check reads `alpha`) and starts the entrance: normally the fly-out, where every node except CRL eases from the origin to its settled position over `FLY_OUT_MS`, driven through `fx`/`fy` and released on landing; on arrival from `/about`, the rise out of CRL instead (see Galaxy Theme).
4. Kapsule debounces force-graph's update by 1ms, so positions are not available synchronously after `graphData()`; `onEngineStop` is the reliable "layout is ready" signal.

CRL cannot be dragged. force-graph decides whether a drag may start from `enableNodeDrag` at mousedown, and hover is always known by then on a mouse, so `onNodeHover` turns dragging off while the pointer is over CRL; the gesture pans the view instead. `onNodeDrag`/`onNodeDragEnd` also hold CRL at the origin as a fallback for touch, where hover is not known before the touch starts.

### Guest Graph

Visitors add nodes to `/graph` as pixel spaceships (see Galaxy Theme), behind the "Show spaceships" toggle (off on every visit). Turning it on fetches `GET /graph/ships`; the page load itself never touches Postgres. With ships shown, clicking empty canvas opens a form (name, page or category, optional markdown text for pages, optional author) and launches the ship at the click point. Its creator then gets "Dock": every node it may dock to gets an amber ring (vault categories, notes and other docked ships on screen, plus CRL when the ship is a category) and a click docks it there. One ship at a time: empty-space clicks and the toggle are locked until it is done. The one-use `editToken` returned on creation lives only in the page's memory, so nobody (including the creator after a reload) can rewire a ship later.

- **No unattached ships**: a ship with no chain of edges to a vault node (directly, or through docked ships) is never drawn (its creator left before docking, or its parent left the vault), except the one being docked. Done on an undocked ship first warns; confirming ("Destroy it") calls `DELETE /graph/ships` and plays a pixel explosion where the ship was. A creator who closes the tab leaves an undocked row in Postgres: hidden, and pruned by hand (rows in `guest_nodes` with no `guest_links` row) from the dashboard's Postgres **Data** tab; deleting a node cascades to its links.
- **Data**: `db.ts` sets up the pool and `CREATE TABLE IF NOT EXISTS` on first use, not at startup and not in a hook, so every other page works when `DATABASE_URL` is unset or Postgres is down. `DATABASE_URL` is declared in `src/env.ts` and read from `$app/env/private` (dev loads `.env`; `process.env` does not see it under Vite).
- **Code**: `src/lib/ships.svelte.ts` (`Ships` class) holds the guest data, launch / dock / destroy flow, drift, radar, pings and explosions; `ShipsUI.svelte` renders its overlays; `Graph.svelte` owns the force-graph instance and calls `applyShips()` to put the shown ships on screen.
- **Radar and pings**: turning ships on starts `sweep()`: the ships join the graph invisible, and a dotted ring races out from CRL (`RADAR_PX_PER_S`); each ship fades in as the ring reaches it and sends out ripples (`RIPPLES` dotted rings), and its edges are drawn out after `EDGE_DELAY_MS` by its first signal. A newly launched ship sends the same ripples. Reduced motion skips the sweep.
- **Edges**: stored `guest -> parent` but drawn parent -> child, so `applyShips()` flips them. In the contracted view a ship docked to a hidden sub-category is drawn docked to the nearest ancestor on screen. The links endpoint only accepts a vault category or note on the graph, a ship (a UUID, which `createGuestLink` checks exists and does not hang from the docking ship, so no cycle forms), or `crl`, which `createGuestLink` refuses for guest pages so CRL's direct children stay categories.
- **Vault nodes never move for ships**: `applyShips()` pins every vault node (`fx`/`fy`) where it settled, reuses every node object, and adds the ships near their parent with the same short alphaMin warmup, so only ships answer the forces. A vault node dragged while ships are shown is re-pinned where it is dropped. Hiding ships removes them and releases the pins at the next engine stop (`unpinOnStop`), after a rebuild that changes nothing. A Contract toggle rebuilds the view without ships; they return, pinned to the new layout, once its fly-out lands.
- **Untrusted text**: `renderGuestMarkdown` drops raw HTML (no `allowDangerousHtml`, no `rehypeRaw`), runs `rehype-sanitize` (GitHub schema minus `img`) *before* KaTeX and highlight.js so their `class`/`style` output survives, and stores the resulting HTML. The author name is only ever rendered as text. Covered by `tests/guest-markdown.test.ts`.
- **Rate limit**: 10 writes (ship POSTs, DELETEs and links together) per IP per hour, in process memory; IP from Railway's `X-Real-IP`, else `getClientAddress()`. Per-container: move it to Postgres if the service ever scales out.

### Node Images

Categories, and any page with an image, are drawn as pixel planets made from their image (see Galaxy Theme); a configured `ROOT_IMAGE` would replace CRL's solar system and is drawn smooth. Pages take `image:` from their frontmatter; CRL and categories take theirs from `src/lib/nodeImages.ts`, where `CATEGORY_IMAGES` is keyed by folder path (`cmu/scottylabs`), not bare slug, since nested folders can share a name. Values resolve server-side in `buildGraphData`: a value starting with `/` or `http` is used as a URL (files in `static/` live at the site root), anything else is a vault attachment found the same way as `![[name.png]]`, and Obsidian's `"[[name.png]]"` form is accepted. An unresolvable value leaves the node a plain planet or star. On the client each distinct URL is decoded once; a node paints without its image until it arrives. In the contracted view only top-level categories exist, so a subfolder's image only shows in the full view.

### force-graph vs. the React wrapper

`force-graph` is the framework-agnostic library that `react-force-graph-2d` wraps. It has no `onEngineStart` (that callback is added by the React wrapper); the load sequence above uses `onEngineStop` instead.

### Adding a New Category

1. Create a folder anywhere in `website-slash-blog/`; nesting folders nests categories.
2. The `[...path]` route and the graph pick it up on the next request; nothing to register.
3. It stays out of the graph and listings until some visible page exists somewhere beneath it (same "reachable by URL, not advertised" rule as hidden pages). Layout positions are not hardcoded.

### Vault Images

Every image a note uses lives in an `images/` folder beside that note, e.g. `Research/Paper Notes/images/Screenshot....png`. Three pieces keep it that way:

- `website-slash-blog/.obsidian/app.json` sets `attachmentFolderPath` to `./images`, so Obsidian saves new pastes there.
- `scripts/vault-images.ts` (run by `node`; Node 22.18+ strips the types natively) checks placement in `lint:notes` and moves images into place in `format:notes` (`--fix`). An image used from several folders is copied into each; a `COPYFILE_EXCL` copy refuses to overwrite a different file of the same name. Embeds that resolve to no file are reported as `missing`. Embeds are never rewritten: Obsidian and `resolveAttachment` both find a bare `![[name.png]]` wherever it lives.
- `vault.ts` never treats a folder named `images` as a category, and `resolveAttachment` checks `<noteDir>/images/` first. A real category named "images" is therefore impossible.

### Vault Frontmatter

Recognized fields:

|Field|Effect|
|---|---|
|`alias` / `aliases`|Display name for graph nodes and page titles (priority: `alias` > `aliases[0]` > `title` > filename)|
|`created` / `date`|Post date (YYYY-MM-DD); falls back to file birthtime|
|`hide`|`true`/`"true"`/`"yes"`/`"1"` excludes the page from the graph and category listings (the page is still reachable by direct URL). A note whose body is empty is excluded the same way, unless it is `type: link`|
|`type`|`"link"` makes the post page render a `<LinkCard>` above the body|
|`link`|URL used by `type: link` posts|
|`paper`|URL to source paper PDF (used by paper posts)|
|`replication`|URL to GitHub replication repo|
|`status`|Completion status string|
|`image`|Image painted inside the page's graph node (see Node Images)|
|`parents`|Extra parents beyond the note's own folder, which still sets its URL. `[[Note]]` names a note (by file name or vault path); a bare entry is a folder path from the vault root (`CMU/Courses`). The graph links the note under each; a folder's listing also shows notes that list it. A link that would close a cycle is dropped, so the hierarchy stays a DAG|

### Markdown Pipeline

`preprocessMarkdown` (in `src/lib/server/vault.ts`) runs a sequence of regex replacements translating Obsidian syntax to standard markdown + HTML:

1. `<https://...>` autolinks to standard markdown links
2. `![[image.png|600]]` to `<img>` with width via `/vault-media/` URL
3. `![[image.png]]` to standard markdown image via `/vault-media/` URL
4. `[[Page|alias]]` to markdown link (flat slug, no category prefix)
5. `[[Page]]` to markdown link
6. `==highlight==` to `<mark>highlight</mark>`

`noteRelativePath` is required for image embed resolution. Omitting it causes `![[...]]` embeds to resolve against the vault root only, then exhaustive search.

`renderMarkdown` (in `src/lib/server/markdown.ts`) then runs one `unified` processor, built once at module scope. Plugin order is load-bearing:

```
remarkParse -> remarkGfm -> remarkMath
  -> remarkRehype { allowDangerousHtml: true } -> rehypeRaw
  -> rehypeKatex -> rehypeHighlight -> rehypeStringify
```

- `remarkMath` must precede `remarkRehype` so `$...$` and `$$...$$` become math nodes before the hast conversion.
- `allowDangerousHtml` + `rehypeRaw` is what preserves the raw `<img>` and `<mark>` elements `preprocessMarkdown` emits. Without the pair, both are stripped.
- `rehypeRaw` must run before `rehypeKatex`, or a raw re-parse mangles the rendered KaTeX markup.
- `rehype-highlight` v7 downgrades an unknown code-fence language to a vfile message rather than throwing, so no extra guard is needed.
- `rehypeStringify` needs no `allowDangerousHtml`: after `rehypeRaw` no raw nodes remain.

LaTeX is typeset by KaTeX; `katex/dist/katex.min.css` is imported at the top of `src/app.css`. Do **not** reintroduce brace escaping inside `$...$` spans: that was an MDX workaround and it would feed literal `\{` to KaTeX.

**Wikilink limitation:** generated hrefs are flat (`/page-slug`), not category-prefixed (`/courses/page-slug`). Links to category-scoped pages will 404. Heading-anchor wikilinks (`[[#Section]]`) are deliberately not matched and render as literal text.

### Loader Payload Discipline

Whatever a `load` function returns is serialised into the HTML payload. Every `VaultFile` carries its note's full markdown `content`, so the `[...path]` listing projects down to `{ url, title, date }` per file and `{ url, name }` per subfolder. Never return `cat.files` or a `VaultFile` directly from a loader.

### Path Traversal Guard Pattern

Used in both `vault-media/[...path]/+server.ts` and `vault.ts`: normalize with `path.normalize`, then verify the result starts with `VAULT_PATH + path.sep`. Any `../` escape resolves outside the prefix and returns `null` or 404. SvelteKit hands rest parameters already URL-decoded, so `params.path` is used as-is: do not decode it again.

---

## Important Files

|File|Role|
|---|---|
|`src/routes/+page.server.ts`|Index (profile) loader; maps course numbers to review pages|
|`src/routes/graph/+page.server.ts`|Graph loader; reads the vault and builds graph data|
|`src/routes/graph/+page.svelte`|Graph page; renders `<Graph nodes links />`|
|`src/routes/[...path]/+page.server.ts`|Vault loader: resolves a folder (listing) or note (preprocess + render markdown to an HTML string)|
|`src/lib/graphLayout.ts`|Pure graph-view transforms used by `Graph.svelte`: `contract()` and `seedRadial()`|
|`src/lib/graphPainter.ts`|Pixel star, planet, and comet-edge painters, hit area, colours, label measuring and collision radius|
|`src/lib/starfield.ts`|Starfield zoom state, `zoomStars()`, `ZOOM_MS`, `reducedMotion()`|
|`src/lib/components/Starfield.svelte`|Layout-level twinkling pixel starfield: infinite zoom, infinite pan with the graph camera, nebulae and galaxies|
|`src/lib/deepSky.ts`|Procedural pixel nebula and galaxy sprites for the starfield|
|`src/lib/pixel.ts`|`pixelDisc()` planet mask, shade levels, FNV-1a `hash()`|
|`src/lib/spaceships.ts`|20 pixel spaceship presets, `shipFor(id)`, `paintShip()`|
|`src/lib/ships.svelte.ts`|`Ships`: visitor spaceships on `/graph` (guest data, launch / dock / destroy, drift, explosions)|
|`src/lib/components/ShipsUI.svelte`|Spaceship overlays: launch hint, dock / Done bar, toasts, launch form, ship panel|
|`src/routes/graph/ships/+server.ts`|Ship API: GET list, POST create, DELETE with token|
|`src/lib/server/db.ts`|Postgres pool, lazy schema, guest graph reads and writes|
|`src/routes/vault-media/[...path]/+server.ts`|Serves binary vault assets; path-traversal guard + MIME allowlist|
|`src/lib/server/vault.ts`|Core data layer; all vault reads, graph data, markdown preprocessing|
|`src/lib/server/markdown.ts`|unified pipeline; the only place plugin order is decided|
|`src/lib/types.ts`|`Frontmatter`, `VaultFile`, `CategoryInfo`, `GraphNode`, `GraphLink`, `GraphData`|
|`src/lib/components/Graph.svelte`|Full interactive force graph; the imperative `force-graph` integration|
|`src/lib/components/Orbit.svelte`|`/about` pixel solar system: link planets on Kepler orbits around the CRL sun; the sun zooms back out to `/graph`|
|`src/lib/components/CrlNode.svelte`|Shared DOM CRL center button; visually replicated on canvas inside `Graph.svelte`|
|`src/lib/components/LinkCard.svelte`|External-link card with favicon, for `type: link` posts|
|`src/lib/components/CornerLink.svelte`|Fixed bottom-corner button (graph, about, index, or make icon) linking the top-level pages|
|`vite.config.ts`|Holds the SvelteKit config (adapter, preprocess). SvelteKit 3 no longer reads `svelte.config.js`|
|`tailwind.config.ts`|Custom `void` palette, custom animations, typography overrides|
|`src/app.css`|Global stylesheet: highlight.js + KaTeX CSS, Tailwind, keyframes, prose overrides|

### `src/lib/server/vault.ts` Exported API

```ts
slugify(name: string): string
isHidden(f: VaultFile): boolean
getCategories(): CategoryInfo[]          // top-level folders, subfolders as `children`
allFiles(cat: CategoryInfo): VaultFile[] // notes in `cat` and every subfolder, hidden included
hasVisiblePages(cat: CategoryInfo): boolean
resolvePath(segments: string[]): ResolvedPath | null // folder or note named by URL segments
buildGraphData(categories: CategoryInfo[]): GraphData // structure only, no positions
vaultMediaUrl(vaultRelativePath: string): string
preprocessMarkdown(content: string, options?: { noteRelativePath?: string }): string
readVaultMarkdownBody(relativePath: string): { content: string; relativePath: string } | null
```

All synchronous. No caching layer; each call re-reads the filesystem.

### `src/lib/server/markdown.ts` Exported API

```ts
renderMarkdown(content: string): Promise<string>      // trusted vault notes
renderGuestMarkdown(content: string): Promise<string> // untrusted visitor text, sanitized
```

---

## Runtime & Tooling Preferences

- **Node.js 20.19+ / 22.12+** (Vite 8 minimum; no `engines` field in `package.json`).
- **npm only.** `package-lock.json` is committed. Do not use pnpm, yarn, or bun.
- **SvelteKit 3 config lives in `vite.config.ts`.** A `svelte.config.js` file at the repo root is a hard build error.
- **`#lib/*` subpath imports** are declared in `package.json` under `imports`. `$lib` no longer exists.
- `src/lib/server/` is enforced server-only by SvelteKit's guard plugin; `import type` is the escape hatch for types.
- `force-graph` must be imported dynamically inside `onMount` (browser-only canvas).
- The vault path is `process.cwd() + '/website-slash-blog'`, so the server must be started from the repo root. Starting `node build` from elsewhere requires replacing that constant with an env-var-derived path read through `$app/env/private`.
- **Prettier:** `proseWrap: preserve`, `embeddedLanguageFormatting: off` for vault markdown.
- **VSCode:** install `DavidAnson.vscode-markdownlint`, `esbenp.prettier-vscode`, and the official Svelte extension.
- **`DATABASE_URL`** (optional): Postgres for `/graph`'s visitor spaceships, e.g. `postgres://localhost/website_dev` in `.env`; on Railway, the Postgres service's connection string. Everything else needs no environment variables.

---

## Deployment

Railway project `website` (Hobby plan), environment `production`, both services in `us-east`:

- `web`: this repo, built by Railpack (`npm run build`, `npm start`). Variables: `DATABASE_URL=${{Postgres.DATABASE_URL}}` (private network), `PROTOCOL_HEADER=x-forwarded-proto`, `HOST_HEADER=x-forwarded-host` (so `event.url` is the public `https://` origin behind Railway's proxy).
- `Postgres`: Railway's Postgres template with a volume. Tables are created on the first `/graph/ships` request. No public TCP proxy. For pruning, use the dashboard's Postgres **Data** tab. `railway ssh` / `railway connect` authenticate with whichever key `ssh` offers first, and on this machine the agent's `id_ed25519` belongs to a *different* Railway account (ScottyLabs), so check which account answers with a harmless command before running anything over them.

Pushes to GitHub `thesuperRL/website` `main` deploy automatically (service source set with `railway service source connect --repo thesuperRL/website --branch main --service web`). `railway up -s web --ci` from the repo root still works for an out-of-band deploy of the working tree, uncommitted edits included.

Gotchas:

- **One region only on Hobby.** `railway scale` changes *add* regions; zero the old one by its short ID (`railway scale -s web ams=0 us-east=1`). A deploy created while two regions are configured fails with "Your plan can only deploy to a single region" and no build log; check `railway deployment list -s web --json` for `configErrors`.
- **Domains:** `thesuperrl.com` and `www.thesuperrl.com` (two custom domains is the Hobby limit per service). DNS is at Cloudflare and both records must be **DNS only (grey cloud)**: `rateLimit.ts` keys on `X-Real-IP`, which Railway's edge sets to the connecting address, so behind Cloudflare's proxy every visitor would share Cloudflare's few IPs and one limit.
- `railway domain <custom>` can print "Failed to create custom domain" even when it succeeded; confirm with `railway domain list -s web`.
- Railpack picks the newest Node (26 at first deploy) since `package.json` has no `engines` field.

## Testing & QA

No test framework. QA is static analysis, a few `node:test` files under `tests/` (run with `npm test`; Node strips the TypeScript itself), plus manual verification:

|Tool|Scope|Command|
|---|---|---|
|svelte-check|All `src/` TS + Svelte; types, a11y, unused CSS|`npm run check`|
|Prettier|All files|`npx prettier --check .`|
|markdownlint-cli2|`website-slash-blog/**/*.md`|`npm run lint:notes`|

`npm run check` is the primary correctness gate. For anything touching the graph, the markdown pipeline, or the media route, also run `npm run build && npm run start` and exercise the affected page: `adapter-node` is the path that actually ships, and it is the only check that exercises `process.cwd()` resolving the vault from the built server bundle.

When scripting graph interactions in a headless browser: force-graph finds the node under the cursor from a pointer position it records from `pointermove`/`pointerdown` on its container, and d3-drag v3 binds `mousedown`. A synthetic drag therefore needs both a `PointerEvent` (to the container) and a `MouseEvent` (to the canvas), each constructed with `view: window`. A bare `mousedown` finds no node and silently pans the view, which looks like a drag that moved everything. The canvas gains the `grabbable` class only while a real node drag is live.

In dev, `window.__crlGraph` is the live force-graph instance (guarded by `import.meta.env.DEV`, so it is compiled out of production builds). `__crlGraph.graphData()` gives settled node positions and resolved links, which is how layout changes are measured: count link-segment crossings and the furthest node's distance from CRL before and after. The dev server also serves source modules, so a test can `import('/src/lib/graphLayout.ts')` in the page and push a synthetic tree through `contract`/`seedRadial` and the live forces. Measure in a visible tab: browsers pause `requestAnimationFrame` in background tabs, which freezes the fly-out with every node still at CRL.
