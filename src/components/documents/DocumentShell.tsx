import Link from 'next/link'
import type { CategoryConfig } from '../../../config/categories'
import type { VaultFile } from '@/lib/vault'

interface Props {
  file:         VaultFile
  cfg:          CategoryConfig
  categorySlug: string
  children:     React.ReactNode
}

export default function DocumentShell({ file, cfg, categorySlug, children }: Props) {
  return (
    <div
      className="min-h-dvh page-enter"
      style={{ backgroundColor: cfg.bgColor }}
    >
      <header
        className="sticky top-0 z-10 backdrop-blur border-b"
        style={{
          backgroundColor: cfg.bgColor + 'cc',
          borderColor: cfg.nodeColor + '33',
        }}
      >
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center gap-2 text-sm">
          <Link
            href="/"
            className="opacity-50 hover:opacity-80 transition-opacity"
            style={{ color: cfg.textColor }}
          >
            Graph
          </Link>
          <span className="opacity-25" style={{ color: cfg.textColor }}>/</span>
          <Link
            href={`/${categorySlug}`}
            className="opacity-50 hover:opacity-80 transition-opacity"
            style={{ color: cfg.textColor }}
          >
            {categorySlug}
          </Link>
          <span className="opacity-25" style={{ color: cfg.textColor }}>/</span>
          <span className="opacity-80 truncate max-w-[180px]" style={{ color: cfg.textColor }}>
            {file.title}
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-14">
        <h1
          className="text-4xl sm:text-5xl font-bold tracking-tight mb-4 leading-tight"
          style={{ color: cfg.textColor }}
        >
          {file.title}
        </h1>

        <div className="flex flex-wrap items-center gap-3 mb-10">
          {file.created && (
            <time
              className="text-sm opacity-50"
              style={{ color: cfg.textColor }}
              dateTime={file.created}
            >
              {file.created}
            </time>
          )}

          {Array.isArray(file.frontmatter.tags) && file.frontmatter.tags.length > 0 && (
            <>
              <span className="opacity-20 text-sm" style={{ color: cfg.textColor }}>·</span>
              <div className="flex flex-wrap gap-2">
                {(file.frontmatter.tags as string[]).map(tag => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full text-xs font-medium"
                    style={{
                      backgroundColor: cfg.nodeColor + '35',
                      color: cfg.accentColor,
                      border: `1px solid ${cfg.nodeColor}50`,
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {typeof file.frontmatter.description === 'string' && (
          <p
            className="text-lg opacity-60 mb-10 leading-relaxed border-l-2 pl-4"
            style={{ color: cfg.textColor, borderColor: cfg.accentColor + '80' }}
          >
            {file.frontmatter.description}
          </p>
        )}

        {children}
      </main>
    </div>
  )
}
