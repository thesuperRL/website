export interface SocialLink {
  id:    string
  label: string
  href:  string
}

/** Center profile photo — add `public/images/ryan-li.jpg` to replace the fallback. */
export const profilePhoto = '/images/ryan-li.jpg'

export const socialLinks: SocialLink[] = [
  {
    id:    'github',
    label: 'GitHub',
    href:  'https://github.com/thesuperRL',
  },
  {
    id:    'codeberg',
    label: 'Codeberg',
    href:  'https://codeberg.org/thesuperRL',
  },
  {
    id:    'linkedin',
    label: 'LinkedIn',
    href:  'https://www.linkedin.com/in/ryanli',
  },
  {
    id:    'resume',
    label: 'Resume',
    href:  '/resume.pdf',
  },
]
