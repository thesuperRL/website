export interface SocialLink {
  id: string
  label: string
  href: string
  external: boolean
}

export const socialLinks: SocialLink[] = [
  { id: 'github', label: 'GitHub', href: 'https://github.com/thesuperRL', external: true },
  { id: 'codeberg', label: 'Codeberg', href: 'https://codeberg.org/thesuperRL', external: true },
  { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/ryanli', external: true },
  { id: 'resume', label: 'Resume', href: '/resume.pdf', external: false },
]
