import type { CategoryConfig } from '../../../../config/categories'

interface LinkItem {
  label: string
  href:  string
}

interface Props {
  links: LinkItem[]
  cfg:   CategoryConfig
}

export default function LinkBar({ links, cfg }: Props) {
  if (links.length === 0) return null

  return (
    <div className="flex flex-wrap gap-3 mb-10">
      {links.map(link => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-opacity hover:opacity-80"
          style={{
            backgroundColor: cfg.nodeColor + '30',
            color: cfg.accentColor,
            border: `1px solid ${cfg.nodeColor}55`,
          }}
        >
          {link.label}
          <span aria-hidden className="opacity-50">↗</span>
        </a>
      ))}
    </div>
  )
}
