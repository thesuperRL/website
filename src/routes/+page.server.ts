import { allFiles, isHidden, resolvePath } from '#lib/server/vault.ts'
import type { PageServerLoad } from './$types'

const COURSE_CODE = /^\d{2}-\d{3}/

// Maps a course number ("15-251") to its review page in the vault's CMU/Courses
// folder (subfolders included), so the page can link a course only when a
// review exists. Vault file slugs start with the course number because the
// notes are named "15-251 ...".
export const load: PageServerLoad = () => {
  const hit = resolvePath(['cmu', 'courses'])
  const reviews: Record<string, string> = {}
  for (const f of hit?.kind === 'category' ? allFiles(hit.category) : []) {
    const code = f.slug.match(COURSE_CODE)?.[0]
    if (code && !isHidden(f)) reviews[code] = f.url
  }
  return { reviews }
}
