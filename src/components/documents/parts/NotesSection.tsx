import { Suspense } from 'react'
import MarkdownContent from '@/components/MarkdownContent'
import { readVaultMarkdownBody, vaultMediaUrl } from '@/lib/vault'
import type { CategoryConfig } from '../../../../config/categories'
import type { NotesMode } from '../../../../config/documentTypes'

interface Props {
  mode:             NotesMode
  inlineContent:    string
  notesPath?:       string
  noteRelativePath: string
  cfg:              CategoryConfig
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

export default async function NotesSection({
  mode,
  inlineContent,
  notesPath,
  noteRelativePath,
  cfg,
}: Props) {
  let content = inlineContent
  let sourcePath = noteRelativePath

  if (mode === 'embed' && notesPath) {
    const embedded = readVaultMarkdownBody(notesPath)
    if (embedded) {
      content = embedded.content
      sourcePath = embedded.relativePath
    }
  }

  return (
    <section>
      <h2
        className="text-2xl font-bold tracking-tight mb-6"
        style={{ color: cfg.textColor }}
      >
        Notes
      </h2>

      {mode === 'pdf' && notesPath ? (
        <iframe
          src={vaultMediaUrl(notesPath)}
          title="Reading notes"
          className="w-full rounded-lg border"
          style={{ borderColor: cfg.nodeColor + '44', minHeight: '80vh' }}
        />
      ) : (
        <Suspense fallback={<MarkdownFallback cfg={cfg} />}>
          <MarkdownContent
            content={content}
            noteRelativePath={sourcePath}
            accentColor={cfg.accentColor}
          />
        </Suspense>
      )}
    </section>
  )
}
