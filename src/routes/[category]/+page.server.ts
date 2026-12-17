import { error } from '@sveltejs/kit'
import { getCategories, isHidden } from '#lib/server/vault.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = ({ params }) => {
  const cat = getCategories().find((c) => c.slug === params.category)
  if (!cat) error(404, 'Category not found')

  // Project down to what the listing renders. `cat.files` carries the full
  // markdown body of every post, and whatever `load` returns is serialised
  // into the HTML payload.
  return {
    name: cat.name,
    slug: cat.slug,
    files: cat.files
      .filter((f) => !isHidden(f.frontmatter))
      .map((f) => ({ slug: f.slug, title: f.title, date: f.date }))
  }
}
