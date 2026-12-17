import { error } from '@sveltejs/kit'
import { renderMarkdown } from '#lib/server/markdown.ts'
import { getFile, preprocessMarkdown } from '#lib/server/vault.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params }) => {
  const file = getFile(params.category, params.slug)
  if (!file) error(404, 'Not found')

  const html = await renderMarkdown(
    preprocessMarkdown(file.content, { noteRelativePath: file.relativePath })
  )

  return {
    category: params.category,
    title: file.title,
    date: file.date,
    html,
    link: file.frontmatter.type === 'link' ? (file.frontmatter.link ?? null) : null
  }
}
