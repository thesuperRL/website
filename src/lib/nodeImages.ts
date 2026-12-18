// Images painted inside graph nodes that have no frontmatter of their own:
// the CRL root and the category folders. Page nodes set theirs with
// `image:` in their own frontmatter instead.
//
// Values are resolved the same way as a page's `image:` field:
//   - starting with `/` or `http`: used as a URL. Files in static/ are served
//     from the site root, so static/images/tartan.png is '/images/tartan.png'.
//   - anything else: a vault attachment, found the same way as ![[name.png]].

// Ryan's photo: the index page's portrait and the sun of /about's solar
// system (CrlNode.svelte), so swapping the photo is replacing
// static/images/pfp.jpg. Vendored, not hotlinked, so it survives the source
// page changing.
export const PROFILE_PHOTO = '/images/pfp.jpg'

// The graph's CRL deliberately has no photo: it is the plain white star the
// camera dives into, and the photo only appears once /about's sun takes over.
export const ROOT_IMAGE: string | undefined = undefined

// Keyed by the category's folder path from the vault root: each folder name
// lowercased with spaces as hyphens, joined with `/` (CMU/ScottyLabs is
// 'cmu/scottylabs'), which is also its URL without the leading slash. A bare
// slug would not do: folders nest, so two could share a name.
export const CATEGORY_IMAGES: Record<string, string> = {
  arknights: '/images/arknights.png',
  cmu: '/images/tartan.png',
  'cmu/scottylabs': '/images/scottylabs.png',
  // CyLab's own favicon (www.cylab.cmu.edu's `shortcut icon`), not the shared
  // CMU Engineering apple-touch icon that site also links. 32x32 is the
  // largest size CyLab publishes.
  research: '/images/research-cylab.png',
}
