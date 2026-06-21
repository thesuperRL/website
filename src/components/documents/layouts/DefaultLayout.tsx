import { Suspense } from 'react'
import MarkdownContent from '@/components/MarkdownContent'
import DocumentShell from '@/components/documents/DocumentShell'
import type { CategoryConfig } from '../../../../config/categories'
import type { VaultFile } from '@/lib/vault'

interface Props {
  file:         VaultFile
  cfg:          CategoryConfig
  categorySlug: string
}

function MarkdownFallback({ cfg }: { cfg: CategoryConfig }) {
  return (
    <div className="animate-pulse space-y-3">
      {[...Array(6)].map((_, i) => (
        <div
          key={i}
          className="h-4 rounded"
          style={{ backgroundColor: cfg.nodeColor + '25', width: `${70 + (i % 3) * 10}%` }}
        />
      ))}
    </div>
  )
}

export default function DefaultLayout({ file, cfg, categorySlug }: Props) {
  return (
    <DocumentShell file={file} cfg={cfg} categorySlug={categorySlug}>
      <Suspense fallback={<MarkdownFallback cfg={cfg} />}>
        <MarkdownContent
          content={file.content}
          noteRelativePath={file.relativePath}
          accentColor={cfg.accentColor}
        />
      </Suspense>
    </DocumentShell>
  )
}
