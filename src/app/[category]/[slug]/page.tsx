import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { getCategories, getFile, preprocessMarkdown } from '@/lib/vault'
import MarkdownContent from '@/components/MarkdownContent'

type Props = { params: Promise<{ category: string; slug: string }> }

export async function generateStaticParams() {
  return getCategories().flatMap(c =>
    c.files.map(f => ({ category: c.slug, slug: f.slug })),
  )
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params
  const file = getFile(category, slug)
  return { title: file?.title ?? slug }
}

export default async function PostPage({ params }: Props) {
  const { category, slug } = await params
  const file = getFile(category, slug)
  if (!file) notFound()

  const content = preprocessMarkdown(file.content, { noteRelativePath: file.relativePath })

  return (
    <main className="min-h-screen p-8 page-enter">
      <div className="max-w-3xl mx-auto">
        <Link
          href={`/${category}`}
          className="text-violet-400 hover:text-violet-300 text-sm mb-8 inline-block"
        >
          {file.frontmatter.title ? category : 'Back'}
        </Link>
        <h1 className="text-3xl font-bold text-white mb-2">{file.title}</h1>
        {file.date && <p className="text-sm text-slate-500 mb-8">{file.date}</p>}
        <article className="prose prose-invert max-w-none mt-8">
          <Suspense fallback={<div className="animate-pulse h-32 rounded bg-void-800" />}>
            <MarkdownContent content={content} />
          </Suspense>
        </article>
      </div>
    </main>
  )
}
