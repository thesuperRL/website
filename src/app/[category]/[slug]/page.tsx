import { getFile, getCategories } from '@/lib/vault'
import { categoryConfig, defaultConfig } from '../../../../config/categories'
import { parsePaperReplication, resolveDocumentType } from '../../../../config/documentTypes'
import DefaultLayout from '@/components/documents/layouts/DefaultLayout'
import PaperReplicationLayout from '@/components/documents/layouts/PaperReplicationLayout'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

interface Props {
  params: Promise<{ category: string; slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params
  const file = getFile(category, slug)
  return { title: file?.title ?? 'Post' }
}

export async function generateStaticParams() {
  const categories = getCategories()
  return categories.flatMap(c =>
    c.files.map(f => ({ category: c.slug, slug: f.slug })),
  )
}

export default async function PostPage({ params }: Props) {
  const { category: categorySlug, slug } = await params

  const file = getFile(categorySlug, slug)
  if (!file) notFound()

  const cfg = categoryConfig[categorySlug] ?? defaultConfig
  const docType = resolveDocumentType(file.frontmatter)

  if (docType === 'paper-replication') {
    const fields = parsePaperReplication(file.frontmatter)
    if (fields) {
      return (
        <PaperReplicationLayout
          file={file}
          cfg={cfg}
          categorySlug={categorySlug}
          fields={fields}
        />
      )
    }
  }

  return (
    <DefaultLayout file={file} cfg={cfg} categorySlug={categorySlug} />
  )
}
