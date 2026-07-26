import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCategories } from '@/lib/vault'

type Props = { params: Promise<{ category: string }> }

export async function generateStaticParams() {
  return getCategories().map(c => ({ category: c.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params
  const cat = getCategories().find(c => c.slug === category)
  return { title: cat?.name ?? category }
}

export default async function CategoryPage({ params }: Props) {
  const { category } = await params
  const cat = getCategories().find(c => c.slug === category)
  if (!cat) notFound()

  return (
    <main className="min-h-screen p-8 page-enter">
      <Link href="/" className="text-violet-400 hover:text-violet-300 text-sm mb-8 inline-block">
        Back to graph
      </Link>
      <h1 className="text-3xl font-bold text-white mb-8">{cat.name}</h1>
      {cat.files.length === 0 ? (
        <p className="text-slate-500">No files yet.</p>
      ) : (
        <ul className="space-y-3">
          {cat.files.map(file => (
            <li key={file.slug}>
              <Link
                href={`/${cat.slug}/${file.slug}`}
                className="block p-4 rounded-lg bg-void-900 hover:bg-void-800 transition-colors"
              >
                <span className="font-semibold text-white">{file.title}</span>
                {file.date && (
                  <span className="ml-3 text-xs text-slate-500">{file.date}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
