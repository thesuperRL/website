export interface SocialLink {
  id: string
  label: string
  href: string
  external: boolean
  // Logo shown in the orbit node instead of a built-in icon: a single-colour
  // (black on transparent) SVG in static/images/. It is drawn as a mask over
  // the node's text colour, so any colour in the file is ignored; only its
  // shape shows. Vendored rather than hotlinked, so a third-party outage
  // cannot blank an icon.
  image?: string
}

export const socialLinks: SocialLink[] = [
  { id: 'github', label: 'GitHub', href: 'https://github.com/thesuperRL', external: true },
  {
    id: 'codeberg',
    label: 'Codeberg',
    href: 'https://codeberg.org/thesuperRL',
    external: true,
    image: '/images/codeberg.svg',
  },
  {
    id: 'scottylabs-forgejo',
    label: 'Forgejo',
    href: 'https://git.cmu.dev/thesuperRL',
    external: true,
    image: '/images/scottylabs-forgejo.svg',
  },
  { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/ryan-li-ab139919b/', external: true },
  // PDFs in static/; replace the file to update a resume, the URL stays put.
  { id: 'resume-research', label: 'Research Resume', href: '/resume-research.pdf', external: false },
  { id: 'resume-swe', label: 'SWE Resume', href: '/resume-swe.pdf', external: false },
]
