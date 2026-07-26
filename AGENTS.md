# Repository Guidelines

## Project Overview

Ryan Li's personal portfolio website. The homepage renders a full-screen force-directed knowledge graph (react-force-graph-2d + d3-force) where Ryan Li is the center node and Obsidian vault subdirectories and posts orbit around him. Clicking a node navigates to the matching category or post page. The `/about` page shows an animated social-link orbit (animejs). Content comes from a co-located Obsidian vault (`website-slash-blog/`) with no database or CMS API: the Next.js app reads `.md` files at request or build time via `src/lib/vault.ts`.

Stack: Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v3, gray-matter, next-mdx-remote, animejs 4, d3-force 3.

---

## Architecture & Data Flow

```
website-slash-blog/           <- Obsidian vault (CMS source of truth)
       |
       v  (fs reads, gray-matter parse)
src/lib/vault.ts              <- core data layer; all vault reads live here
       |
       +-> Server Components  <- synchronous reads, no useEffect, no client fetching
       |         |
       |         v
       |   Client Components  <- 'use client'; interactivity only (graph, animations)
       |
       +-> config/            <- shared constants; importable from server and client
```

Key flow:

1. `vault.ts` reads vault directories: `getCategories()`, `getFile()`, `buildGraphData()`.
2. Server Components call vault functions and pass serializable data as props to Client Components.
3. `react-force-graph-2d` is loaded via `next/dynamic` with `{ ssr: false }` (browser-only canvas).
4. Page transitions (graph to about and back) use `CenterTransitionContext` + `sessionStorage` to persist state across Next.js router navigations.
5. Binary vault assets (images, PDFs) are served by `src/app/vault-media/[...path]/route.ts` with immutable cache headers.

### Route Map

| Route | File | Notes |
|---|---|---|
| `/` | `src/app/page.tsx` | `force-dynamic`; calls vault synchronously |
| `/about` | `src/app/about/page.tsx` | passes `hasProfilePhoto` bool to `HomeOrbit` |
| `/[category]` | `src/app/[category]/page.tsx` | `generateStaticParams` via `getCategories()` |
| `/[category]/[slug]` | `src/app/[category]/[slug]/page.tsx` | dispatches layout from frontmatter `type` field |
| `/vault-media/[...path]` | `src/app/vault-media/[...path]/route.ts` | binary asset proxy with path-traversal guard |

### Center Transition State Machine

User clicks center node on graph or about page. `CenterTransitionContext` calls the registered retract handler (graph collapses nodes or orbit retracts). After 520 ms, it writes `'from-graph'` or `'from-about'` to `sessionStorage` key `center-transition-enter`, then calls `router.push`. The destination page reads and clears the key via `consumeCenterTransitionEnter()` and starts the enter animation.

---

## Key Directories

| Path | Purpose |
|---|---|
| `src/app/` | Next.js App Router pages and route handlers |
| `src/app/[category]/` | Dynamic category listing pages |
| `src/app/[category]/[slug]/` | Individual post and document pages |
| `src/app/vault-media/[...path]/` | Route handler for binary vault assets |
| `src/components/` | React components (mix of Server and Client) |
| `src/components/documents/` | Document layout system: `DocumentShell`, `DefaultLayout`, `PaperReplicationLayout`, `NotesSection`, `LinkBar` |
| `src/lib/` | Data layer and animation utilities |
| `src/context/` | React context providers (`CenterTransitionContext`) |
| `src/types/` | Empty; all types are co-located with the files that define them |
| `config/` | Site-wide constants outside `src/`; scanned by Tailwind for class detection |
| `website-slash-blog/` | Obsidian vault; subdirectory = website category, `.md` file = post |
| `public/images/` | Only `tartan.png` (CMU tartan texture for the `courses` graph node) |
| `scripts/` | Empty; all automation goes through `package.json` scripts |

---

## Development Commands

```bash
npm run dev            # Next.js dev server with HMR
npm run build          # Production build
npm run start          # Serve production build
npm run lint           # ESLint via next lint (all TS/TSX under src/)
npm run lint:notes     # markdownlint-cli2 on website-slash-blog/**/*.md
npm run format:notes   # markdownlint-cli2 --fix then prettier on vault .md files
npx tsc --noEmit       # Type check (no typecheck script in package.json)
```

No pre-commit hooks. Run lint and type check manually before committing.

---

## Code Conventions & Common Patterns

### Server vs Client Components

Default to Server Components. Add `'use client'` only for event handlers, browser APIs, animejs, or react-force-graph-2d.

Browser-only libraries use `next/dynamic` with `{ ssr: false }`:

```tsx
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false });
```

`Graph.tsx` casts the result to `any` (noted with an eslint-disable comment) because the library's type signatures conflict with canvas callback parameters.

Server Components call vault functions directly. No `useEffect`, no `fetch`, no SWR or React Query.

Async Server Components are valid (`MarkdownContent.tsx` is `async` because `MDXRemote` from `next-mdx-remote/rsc` is async). Always wrap them in `Suspense` with a consistent `MarkdownFallback` skeleton.

`Providers.tsx` exists only to mount `CenterTransitionProvider` as a Client Component inside the Server Component root layout.

### TypeScript

- **Strict mode on.** `strict: true`, `isolatedModules: true`. No `any` escapes except the documented graph cast.
- **No enums.** Use string literal unions: `type DocumentType = 'paper-replication' | 'default'`.
- **No generics in app code.** Keep types simple and co-located.
- **`as const`** for static maps (e.g. the icons registry in `SocialIcons.tsx`).
- `@/*` path alias resolves to `src/*`. Use it for all cross-directory imports within `src/`.
- `config/` is imported by relative path or package path (e.g. `'../../config/categories'`).

### Naming

- Components: `PascalCase.tsx`
- Hooks and utilities: `camelCase.ts`
- Duration and size constants: `SCREAMING_SNAKE_CASE` (e.g. `RETRACT_DURATION_MS`, `PROFILE_NODE_DIAMETER_PX`)
- Vault slugs: lowercase kebab-case via `slugify()`. Config keys in `config/categories.ts` must manually match slugified folder names.

### Styling

- **Tailwind CSS v3.** Custom `void` palette (`void-50` through `void-950`) for the dark theme. Background `void-950 = #0d0b1e`.
- **`@tailwindcss/typography`** powers `prose prose-invert` on all markdown content pages.
- **CSS custom properties** (`--bg-void`, `--accent`) defined in `src/app/globals.css` for values Tailwind cannot reach (canvas backgrounds).
- Custom Tailwind animations: `page-enter` (scale + fade, 0.45s) and `fade-in` (0.3s).
- Keyframes `orbit-spin`, `orbit-counter-spin`, and `center-retract-pulse` are defined in `globals.css`, not in `tailwind.config.ts`.
- Category colors come from `CategoryConfig` props. Never hardcode category colors in components.

### Data Fetching and Content

All content reads go through `src/lib/vault.ts`. Never read `website-slash-blog/` directly from components.

`preprocessMarkdown(content, { noteRelativePath })` in `vault.ts` converts Obsidian syntax:
- `<url>` autolinks -> standard markdown links (MDX parses angle-bracket URLs as JSX tags)
- `![[image.png|602]]` -> `<img>` with width attribute via `/vault-media/` URL
- `![[image.png]]` -> standard markdown image via `/vault-media/` URL
- `[[wikilink|alias]]` and `[[wikilink]]` -> plain markdown links (flat slug, no category prefix)
- `==highlight==` -> `<mark>highlight</mark>`
- LaTeX `{` and `}` -> escaped for MDX (which parses braces as JSX expressions)

`noteRelativePath` is required for image embed resolution. Omitting `options` causes `![[...]]` embeds to produce an empty string.

**Wikilink limitation:** generated hrefs are flat (`/page-slug`), not category-prefixed (`/courses/page-slug`). Links to category-scoped pages will break.

### State and Animation Patterns

- `Graph.tsx` stores all mutable animation state in `useRef` (not `useState`) to avoid re-renders inside the physics simulation loop: `zoomLevel`, `isNavigating`, `alphaById`, `enterPlayed`, etc. Only `dims`, `ready`, `overlay`, and `imageTick` are React state.
- Canvas image cache is a module-level `Map<string, ImageCacheEntry>` singleton so images persist across re-renders without refetching.
- `HomeOrbit.tsx` and `Graph.tsx` both explicitly handle React Strict Mode double-effect invocation: restoring full state if the effect runs again after the sessionStorage flag was consumed.

### Path Traversal Guard Pattern

Used in both `vault-media/route.ts` and `vault.ts`: normalize the resolved path with `path.normalize`, then verify it starts with `VAULT_PATH + path.sep`. Any `../` escape resolves outside the prefix and returns `null` or `404`.

### Adding a New Category

1. Create a subdirectory in `website-slash-blog/`.
2. Add an entry in `config/categories.ts` with a `CategoryConfig` (colors, optional image).
3. `generateStaticParams` in `src/app/[category]/page.tsx` picks it up automatically.

### Adding a New Document Type

1. Add the type string to `DocumentType` in `config/documentTypes.ts`.
2. Implement a parser function following the `parsePaperReplication` pattern.
3. Create a layout component in `src/components/documents/layouts/`.
4. Add a dispatch branch in `src/app/[category]/[slug]/page.tsx`.

---

## Important Files

| File | Role |
|---|---|
| `src/app/page.tsx` | Homepage; calls vault synchronously, renders `<Graph>` |
| `src/app/layout.tsx` | Root layout; metadata, wraps in `<Providers>` |
| `src/app/[category]/[slug]/page.tsx` | Post page; resolves document type, dispatches layout |
| `src/app/vault-media/[...path]/route.ts` | Serves binary vault assets; path-traversal guard + MIME allowlist |
| `src/lib/vault.ts` | Core data layer; all vault reads, graph data building, markdown preprocessing |
| `src/lib/graphCenterTransition.ts` | animejs tweens for graph node retract and enter animations |
| `src/lib/drawProfileCenterNode.ts` | Canvas draw helper for the profile node (shared between graph and about) |
| `src/components/Graph.tsx` | Full interactive force graph (1021 lines, client-only) |
| `src/components/HomeOrbit.tsx` | About page orbit animation (animejs) |
| `src/components/MarkdownContent.tsx` | Async Server Component; MDXRemote with remarkGfm + rehypeHighlight |
| `src/components/documents/DocumentShell.tsx` | Shared page chrome for all document types |
| `src/context/CenterTransitionContext.tsx` | Page transition state; exposes `useCenterTransition()` |
| `config/categories.ts` | Per-category visual theme tokens (`CategoryConfig`) |
| `config/profileNode.ts` | Profile node sizing and visual constants shared between canvas and DOM |
| `config/documentTypes.ts` | `DocumentType`, `NotesMode`, `PaperReplicationFields`, `resolveDocumentType()` |
| `config/centerTransition.ts` | Transition timing constants and sessionStorage helpers |
| `config/socialLinks.ts` | `profilePhoto` constant and `socialLinks` array |
| `next.config.ts` | Pins `outputFileTracingRoot`; marks `gray-matter` as `serverExternalPackage` |
| `tailwind.config.ts` | Custom `void` palette, custom animations, typography overrides |
| `src/app/globals.css` | CSS custom properties, orbit/pulse/page-enter keyframes, prose overrides |

### vault.ts Exported API (Summary)

```ts
// Types
VaultFrontmatter, VaultFile, CategoryInfo, GraphNode, GraphLink, GraphData

// Functions
slugify(name: string): string
getCategories(): CategoryInfo[]
getRootFiles(): VaultFile[]
getFile(categorySlug: string, fileSlug: string): VaultFile | null
getRootFile(slug: string): VaultFile | null
readVaultMarkdownBody(relativePath: string): { content: string; relativePath: string } | null
vaultMediaUrl(vaultRelativePath: string): string
resolveVaultAttachment(target: string, noteRelativePath: string): string | null
preprocessMarkdown(content: string, options?: { noteRelativePath?: string }): string
buildGraphData(categories: CategoryInfo[], rootFiles: VaultFile[]): GraphData
shouldShowOnGraph(file: VaultFile): boolean
```

All functions are synchronous. No caching layer; each call re-reads the filesystem.

---

## Runtime & Tooling Preferences

- **Node.js 22** (implied by `@types/node ^22.0.0`; Next.js 16 requires Node 18.18+).
- **npm** only. `package-lock.json` is committed. Do not use pnpm, yarn, or bun.
- **Next.js App Router** exclusively. No Pages Router patterns; no `getServerSideProps` or `getStaticProps`.
- **SWC transpiles** the project. `noEmit: true` in `tsconfig.json`; TypeScript is type-check only.
- `gray-matter` is a `serverExternalPackage` so it runs as native Node `require` and can read vault files that live outside `src/`.
- `outputFileTracingRoot` is set to the repo root to prevent Next.js from picking up a parent-directory lockfile.
- **VSCode:** install `DavidAnson.vscode-markdownlint` and `esbenp.prettier-vscode`.
- **Prettier:** `proseWrap: preserve`, `embeddedLanguageFormatting: off` for vault markdown. All other settings are Prettier defaults (no trailing-comma or semicolon overrides).
- **No environment variables** are required for local development. The vault path is hardcoded as `process.cwd() + '/website-slash-blog'`.

---

## Testing & QA

No automated test framework is installed (no Jest, Vitest, Cypress, or Playwright). The `scripts/` directory is empty.

QA is done through static analysis:

| Tool | Scope | Command |
|---|---|---|
| ESLint (eslint-config-next) | All `src/` TS/TSX | `npm run lint` |
| TypeScript strict mode | Whole project | `npx tsc --noEmit` |
| Prettier | All files | `npx prettier --check .` |
| markdownlint-cli2 | `website-slash-blog/**/*.md` | `npm run lint:notes` |

TypeScript strict mode (`strictNullChecks`, `noImplicitAny`, etc.) is the primary correctness gate.

Notable absent flags: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`.

No pre-commit hooks (no husky, no lint-staged). Run lint and type check manually before committing.
