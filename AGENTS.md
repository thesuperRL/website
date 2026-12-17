# Repository Guidelines

## Project Overview

Ryan Li's personal portfolio website. The homepage renders a full-screen force-directed knowledge graph (`force-graph` + `d3-force`) where the CRL root node is the center and vault categories and pages orbit around it. Clicking nodes routes to category listing or post pages. The `/about` page shows a CSS-animated social-link orbit. Content comes from a co-located Obsidian vault (`website-slash-blog/`) with no database or CMS: the SvelteKit app reads `.md` files per request via `src/lib/server/vault.ts`.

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

1. `getCategories()` reads vault directories, walks `.md` files recursively, parses frontmatter with gray-matter, slugifies names.
2. The homepage `+page.server.ts` calls `buildGraphData(getCategories())`; it attaches deterministic seed positions and returns `{ nodes, links }` as the page payload.
3. `<Graph>` imports `force-graph` dynamically inside `onMount` (browser-only canvas; the analog of `next/dynamic` with `ssr: false`) and mounts it into a `bind:this` div. It then settles the layout with an Obsidian-style force set (link springs, repulsion, centring pull, label-aware collision) described under Graph Layout. The root node is pinned at `fx:0, fy:0`. Clicking root routes to `/about`; clicking category/page calls `goto`.
4. Category pages iterate the projected `files` array their loader returns and link to post URLs.
5. Post pages call `getFile()` + `preprocessMarkdown()` + `renderMarkdown()` in `load`, and the page injects the resulting HTML string with `{@html}`.
6. Images embedded as `![[file.png]]` in markdown resolve to `/vault-media/...` URLs, served by a rest-parameter route handler with path-traversal protection.

### Route Map

|Route|File|Notes|
|---|---|---|
|`/`|`src/routes/+page.server.ts` / `+page.svelte`|server-rendered per request; vault read every time|
|`/about`|`src/routes/about/+page.svelte`|renders `<Orbit />`|
|`/[category]`|`src/routes/[category]/+page.server.ts` / `+page.svelte`|404s via `error(404)` when the slug is unknown|
|`/[category]/[slug]`|`src/routes/[category]/[slug]/+page.server.ts` / `+page.svelte`|renders vault markdown|
|`/vault-media/[...path]`|`src/routes/vault-media/[...path]/+server.ts`|binary asset proxy|
|any error|`src/routes/+error.svelte`|dark-themed status page|

No route exports `prerender` or `ssr`. That is deliberate: under `adapter-node` the vault must be re-read on every request (parity with the old `export const dynamic = 'force-dynamic'`). Literal segments (`about`, `vault-media`) outrank the `[category]` parameter, and no vault category slug collides with either.

### Server vs. Client Boundary

- **Server-only**: everything under `src/lib/server/` (`vault.ts`, `markdown.ts`) and every `+page.server.ts` / `+server.ts`. SvelteKit fails the build if any of it reaches a browser chunk: a build error naming `fs`, `path`, or `node:` in a client chunk means a value import should have been `import type`.
- **Universal**: `src/lib/types.ts` (no imports at all), `src/lib/social.ts`.
- **Components**: all four render on the server and hydrate. `Graph.svelte` keeps the canvas library out of SSR by importing it dynamically inside `onMount`.

No global state store. No context. `Graph.svelte` holds the ForceGraph instance in a plain `let` plus a `configured` boolean guard; `Orbit.svelte` uses a single `$state(false)` for bio visibility. Everything else is stateless server rendering.

---

## Key Directories

|Path|Purpose|
|---|---|
|`src/routes/`|SvelteKit routes: pages, `load` functions, and the media endpoint|
|`src/lib/components/`|Four components: `Graph`, `Orbit`, `CrlNode`, `LinkCard`|
|`src/lib/server/`|Server-only modules: `vault.ts` (all vault reads, graph data, preprocessing) and `markdown.ts` (unified pipeline)|
|`src/lib/types.ts`|Shared vault + graph interfaces; imported by both sides|
|`src/lib/social.ts`|`SocialLink` interface + `socialLinks` array (GitHub, Codeberg, LinkedIn, Resume)|
|`src/app.html`|HTML shell; `<body>` classes and `theme-color` live here|
|`src/app.css`|Global CSS: highlight.js + KaTeX stylesheets, Tailwind directives, keyframes, prose overrides|
|`website-slash-blog/`|Obsidian vault; top-level subdirectory = category, `.md` file = post|
|`static/`|Files served verbatim at the site root (`static/images/tartan.png`)|

---

## Development Commands

```bash
npm run dev            # Vite dev server with HMR (http://localhost:5173)
npm run build          # Production build -> build/ via adapter-node
npm run start          # node build (http://localhost:3000)
npm run preview        # Vite preview of the production client build
npm run check          # svelte-kit sync && svelte-check: types, a11y, unused CSS
npm run lint:notes     # markdownlint-cli2 on website-slash-blog/**/*.md
npm run format:notes   # markdownlint-cli2 --fix then prettier on vault .md files
```

`npm run check` is the single static gate; there is no ESLint and no separate `tsc` step. `svelte-kit sync` runs on install via `prepare` and regenerates `.svelte-kit/`; run `npx svelte-kit sync` by hand if an editor complains about `./$types` or `$app/tsconfig` before the first install.

No pre-commit hooks. Run `npm run check` manually before committing.

---

## Code Conventions & Common Patterns

### TypeScript

- **Strict mode on**, inherited from `$app/tsconfig` (which also sets `verbatimModuleSyntax` and `isolatedModules`).
- No enums; use string literal unions: `type NodeType = 'root' | 'category' | 'page'`.
- Types are co-located with the files that define them, except the shared vault/graph interfaces in `src/lib/types.ts`.
- **Imports use `#lib/...` with the file extension**: `import { getFile } from '#lib/server/vault.ts'`, `import Graph from '#lib/components/Graph.svelte'`. `#lib/*` is a Node subpath import declared in `package.json`; SvelteKit 3 removed the old `$lib` alias. Extension-less `#lib/foo` does not type-resolve.
- `$app/*` imports (`$app/navigation`, `$app/state`) are still SvelteKit-provided and need no declaration.

### Svelte 5

- Runes only: `$props()`, `$state`, `$derived`, `$effect`. No `export let`, no stores.
- Event handlers are properties, not directives: `onclick={...}`, `onerror={...}`.
- Repeated markup fragments use `{#snippet}` + `{@render}`. Snippets declared in markup are **not** addressable from `<script>`, so a `Record<string, Snippet>` lookup table does not work; take the key as a snippet parameter instead (see `Orbit.svelte`).
- `$effect` tracks only the state it actually reads. Guard clauses matter: a leading non-reactive condition that short-circuits (e.g. `if (graph && w && h)`) registers no dependencies and the effect never re-runs. Read the reactive values first.
- `onMount` only honours a *synchronous* return value as a cleanup function. An `async` `onMount` must pair with a separate `onDestroy`.

### Styling

- **Tailwind CSS v3.** Custom `void` palette (`void-50` through `void-950`) for the dark theme. Background `void-950 = #0d0b1e`.
- `@tailwindcss/typography` powers `prose prose-invert` on all markdown content pages.
- `tailwind.config.ts` imports the typography plugin as ESM (`import typography from ...`); `require()` does not work under `"type": "module"`.
- `content` is a single glob: `./src/**/*.{html,js,svelte,ts}`.
- CSS custom property `--bg-void` is defined in `src/app.css`.
- Custom Tailwind animations: `page-enter` (0.45s cubic-bezier scale + fade) and `fade-in` (0.3s ease-out).
- Keyframes `orbit-spin`, `counter-spin`, and `page-enter` are defined in `src/app.css`, not in `tailwind.config.ts`.
- `counter-spin` includes `translate(-50%, -50%)` in the transform so counter-rotation does not fight the absolute positioning of orbit children.

### Naming

- Components: `PascalCase.svelte`
- Utilities: `camelCase.ts`
- Constants: `SCREAMING_SNAKE_CASE`

### Animation Patterns

CSS keyframes only. No JavaScript animation library. The d3 simulation handles physics-based graph node settling.

### Graph Layout

The layout is settled by the d3 simulation at runtime; no positions are hardcoded. `Graph.svelte` mirrors the four knobs Obsidian's graph view exposes, and every layout change should be made by editing those constants rather than by adding forces:

|Constant|Obsidian equivalent|Effect|
|---|---|---|
|`CENTER_FORCE`|Center force|`forceX(0)` + `forceY(0)` strength, via `CENTER_SCALE`|
|`REPEL_FORCE`|Repel force|`forceManyBody` strength, via `REPEL_SCALE`|
|`LINK_FORCE`|Link force|`forceLink` spring stiffness|
|`LINK_DISTANCE`|Link distance|`forceLink` rest length, in world units|

Two deliberate departures from Obsidian:

- The CRL root is pinned at `fx:0, fy:0` (set in `buildGraphData`), and world `(0,0)` is the canvas centre, so the graph stays centred without any camera work. `forceCenter` is explicitly removed: it translates the whole graph so its centre of mass lands on the origin, which fights the pin. `forceX`/`forceY` pull each node toward the origin independently, which does not.
- `forceCollide` sizes each node to its *label's* half-width, not its dot radius. Labels are drawn centred underneath the dot, so what actually collides is a box about one label wide; a radius big enough to clear that horizontally is what keeps labels readable without spreading the whole graph.

`buildGraphData` emits only seed positions: categories spread evenly on a radius-200 circle, pages ringed at radius 140 around their category. Seeds are deterministic, so the settled layout is identical on every load and between dev and production. Nothing needs regenerating when the vault changes.

### force-graph vs. the React wrapper

`force-graph` is the framework-agnostic library; there is no `onEngineStart` callback (that one is added by `react-force-graph-2d`). `Graph.svelte` triggers its force configuration from `onEngineTick` instead: by the first tick `forceLink.initialize()` has already resolved `link.source`/`link.target` into node objects: with `[50, 150, 400]` ms timeouts as a fallback. `graphData()` is chained **last** so no tick can fire before `onEngineTick` is registered.

### Adding a New Category

1. Create a subdirectory in `website-slash-blog/`.
2. The `[category]` route picks it up on the next request; nothing to register.
3. Nothing else. Layout positions are not hardcoded.

### Vault Frontmatter

Recognized fields:

|Field|Effect|
|---|---|
|`alias` / `aliases`|Display name for graph nodes and page titles (priority: `alias` > `aliases[0]` > `title` > filename)|
|`created` / `date`|Post date (YYYY-MM-DD); falls back to file birthtime|
|`hide`|`true`/`"true"`/`"yes"`/`"1"` excludes the page from the graph and category listings (the page is still reachable by direct URL)|
|`type`|`"link"` makes the post page render a `<LinkCard>` above the body|
|`link`|URL used by `type: link` posts|
|`paper`|URL to source paper PDF (used by paper posts)|
|`replication`|URL to GitHub replication repo|
|`status`|Completion status string|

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

Whatever a `load` function returns is serialised into the HTML payload. `CategoryInfo.files` carries the full markdown `content` of every post, so `src/routes/[category]/+page.server.ts` projects down to `{ slug, title, date }`. Never return `cat.files` or a `VaultFile` directly from a loader.

### Path Traversal Guard Pattern

Used in both `vault-media/[...path]/+server.ts` and `vault.ts`: normalize with `path.normalize`, then verify the result starts with `VAULT_PATH + path.sep`. Any `../` escape resolves outside the prefix and returns `null` or 404. SvelteKit hands rest parameters already URL-decoded, so `params.path` is used as-is: do not decode it again.

---

## Important Files

|File|Role|
|---|---|
|`src/routes/+page.server.ts`|Homepage loader; reads the vault and builds graph data|
|`src/routes/+page.svelte`|Homepage; renders `<Graph nodes links />`|
|`src/routes/[category]/[slug]/+page.server.ts`|Post loader; preprocess + render markdown to an HTML string|
|`src/routes/vault-media/[...path]/+server.ts`|Serves binary vault assets; path-traversal guard + MIME allowlist|
|`src/lib/server/vault.ts`|Core data layer; all vault reads, graph data, markdown preprocessing|
|`src/lib/server/markdown.ts`|unified pipeline; the only place plugin order is decided|
|`src/lib/types.ts`|`Frontmatter`, `VaultFile`, `CategoryInfo`, `GraphNode`, `GraphLink`, `GraphData`|
|`src/lib/components/Graph.svelte`|Full interactive force graph; the imperative `force-graph` integration|
|`src/lib/components/Orbit.svelte`|About page CSS-animated orbit (social links + bio toggle)|
|`src/lib/components/CrlNode.svelte`|Shared DOM CRL center button; visually replicated on canvas inside `Graph.svelte`|
|`src/lib/components/LinkCard.svelte`|External-link card with favicon, for `type: link` posts|
|`vite.config.ts`|Holds the SvelteKit config (adapter, preprocess). SvelteKit 3 no longer reads `svelte.config.js`|
|`tailwind.config.ts`|Custom `void` palette, custom animations, typography overrides|
|`src/app.css`|Global stylesheet: highlight.js + KaTeX CSS, Tailwind, keyframes, prose overrides|

### `src/lib/server/vault.ts` Exported API

```ts
slugify(name: string): string
isHidden(fm: Frontmatter): boolean
getCategories(): CategoryInfo[]
getFile(categorySlug: string, fileSlug: string): VaultFile | null
buildGraphData(categories: CategoryInfo[]): GraphData
vaultMediaUrl(vaultRelativePath: string): string
preprocessMarkdown(content: string, options?: { noteRelativePath?: string }): string
readVaultMarkdownBody(relativePath: string): { content: string; relativePath: string } | null
```

All synchronous. No caching layer; each call re-reads the filesystem.

### `src/lib/server/markdown.ts` Exported API

```ts
renderMarkdown(content: string): Promise<string>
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
- **No environment variables** required for local development.

---

## Testing & QA

No automated test framework. QA is static analysis plus manual verification:

|Tool|Scope|Command|
|---|---|---|
|svelte-check|All `src/` TS + Svelte; types, a11y, unused CSS|`npm run check`|
|Prettier|All files|`npx prettier --check .`|
|markdownlint-cli2|`website-slash-blog/**/*.md`|`npm run lint:notes`|

`npm run check` is the primary correctness gate. For anything touching the graph, the markdown pipeline, or the media route, also run `npm run build && npm run start` and exercise the affected page: `adapter-node` is the path that actually ships, and it is the only check that exercises `process.cwd()` resolving the vault from the built server bundle.
