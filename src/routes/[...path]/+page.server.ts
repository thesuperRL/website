import { error } from '@sveltejs/kit'
import { renderMarkdown } from '#lib/server/markdown.ts'
import { adoptedFiles, hasVisiblePages, isHidden, preprocessMarkdown, resolvePath } from '#lib/server/vault.ts'
import type { PageServerLoad } from './$types'

// Vault URLs mirror the folder tree: /cmu/courses is a category listing and
// /research/paper-notes/gaussian-splatting is a note. Literal routes (/graph,
// /about, /vault-media) outrank this catch-all, so it only sees vault paths.
export const load: PageServerLoad = async ({ params }) => {
  const hit = resolvePath(params.path.split('/'))
  if (!hit) error(404, 'Not found')

  if (hit.kind === 'category') {
    const { category } = hit
    // Project down to what the listing renders. Files carry their full
    // markdown body, and whatever `load` returns is serialised into the page.
    return {
      kind: 'category' as const,
      name: category.name,
      back: hit.parentUrl,
      subcategories: category.children
        .filter(hasVisiblePages)
        .map((c) => ({ url: c.url, name: c.name })),
      // Notes elsewhere that list this folder in `parents:` are listed too.
      files: [...category.files.filter((f) => !isHidden(f)), ...adoptedFiles(category)]
        .map((f) => ({ url: f.url, title: f.title, date: f.date })),
    }
  }

  const { file } = hit
  const html = await renderMarkdown(
    preprocessMarkdown(file.content, { noteRelativePath: file.relativePath })
  )
  return {
    kind: 'file' as const,
    back: hit.parentUrl,
    title: file.title,
    date: file.date,
    html,
    link: file.frontmatter.type === 'link' ? (file.frontmatter.link ?? null) : null,
  }
}
