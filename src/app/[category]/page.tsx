import { getCategories } from '@/lib/vault'
import { categoryConfig, defaultConfig } from '../../../config/categories'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

interface Props {
  params: Promise<{ category: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params
  const categories = getCategories()
  const cat = categories.find(c => c.slug === slug)
  return { title: cat?.name ?? 'Category' }
}

export async function generateStaticParams() {
  return getCategories().map(c => ({ category: c.slug }))
}

export default async function CategoryPage({ params }: Props) {
  const { category: categorySlug } = await params

  const categories = getCategories()
  const cat = categories.find(c => c.slug === categorySlug)
  if (!cat) notFound()

  const cfg = categoryConfig[categorySlug] ?? defaultConfig

  return (
    <div
      className="min-h-dvh page-enter"
      style={{ backgroundColor: cfg.bgColor }}
    >
      {/* Nav */}
      <header
        className="sticky top-0 z-10 backdrop-blur border-b"
        style={{
          backgroundColor: cfg.bgColor + 'cc',
          borderColor: cfg.nodeColor + '33',
        }}
      >
        <div className="max-w-4xl mx-auto px-6 h-14 flex items-center gap-3">
          <Link
            href="/"
            className="text-sm transition-opacity opacity-60 hover:opacity-100"
            style={{ color: cfg.textColor }}
          >
            ← Graph
          </Link>
          <span className="opacity-20" style={{ color: cfg.textColor }}>/</span>
          <span className="text-sm font-medium" style={{ color: cfg.textColor }}>
            {cat.name}
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-14">
        {/* Heading */}
        <div className="mb-12">
          <div
            className="inline-block text-xs font-semibold uppercase tracking-widest mb-3 px-2 py-1 rounded"
            style={{ color: cfg.accentColor, backgroundColor: cfg.nodeColor + '22' }}
          >
            {cat.files.length} {cat.files.length === 1 ? 'post' : 'posts'}
          </div>
          <h1
            className="text-5xl font-bold tracking-tight"
            style={{ color: cfg.textColor }}
          >
            {cat.name}
          </h1>
        </div>

        {/* Post list */}
        {cat.files.length === 0 ? (
          <p className="opacity-40 italic text-sm" style={{ color: cfg.textColor }}>
            No posts yet — add .md files to the <code>{cat.name}/</code> folder in your vault.
          </p>
        ) : (
          <ul className="space-y-4">
            {cat.files.map(file => (
              <li key={file.slug}>
                <Link
                  href={`/${categorySlug}/${file.slug}`}
                  className="group block rounded-2xl p-6 transition-all duration-200 hover:scale-[1.01]"
                  style={{
                    backgroundColor: cfg.nodeColor + '18',
                    border: `1px solid ${cfg.nodeColor}35`,
                  }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <h2
                      className="text-xl font-semibold leading-snug group-hover:opacity-100 opacity-90 transition-opacity"
                      style={{ color: cfg.textColor }}
                    >
                      {file.title}
                    </h2>
                    {file.created && (
                      <time
                        className="text-xs shrink-0 mt-1 opacity-50"
                        style={{ color: cfg.textColor }}
                        dateTime={file.created}
                      >
                        {file.created}
                      </time>
                    )}
                  </div>

                  {typeof file.frontmatter.description === 'string' && (
                    <p
                      className="mt-2 text-sm opacity-60 leading-relaxed"
                      style={{ color: cfg.textColor }}
                    >
                      {file.frontmatter.description}
                    </p>
                  )}

                  {Array.isArray(file.frontmatter.tags) && file.frontmatter.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-4">
                      {(file.frontmatter.tags as string[]).map(tag => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full text-xs font-medium"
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
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
