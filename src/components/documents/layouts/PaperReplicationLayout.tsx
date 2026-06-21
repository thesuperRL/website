import DocumentShell from '@/components/documents/DocumentShell'
import LinkBar from '@/components/documents/parts/LinkBar'
import NotesSection from '@/components/documents/parts/NotesSection'
import type { PaperReplicationFields } from '../../../../config/documentTypes'
import type { CategoryConfig } from '../../../../config/categories'
import type { VaultFile } from '@/lib/vault'

interface Props {
  file:         VaultFile
  cfg:          CategoryConfig
  categorySlug: string
  fields:       PaperReplicationFields
}

export default function PaperReplicationLayout({ file, cfg, categorySlug, fields }: Props) {
  const links = [
    { label: 'Paper', href: fields.paper },
    ...(fields.replication ? [{ label: 'Replication', href: fields.replication }] : []),
  ]

  return (
    <DocumentShell file={file} cfg={cfg} categorySlug={categorySlug}>
      <LinkBar links={links} cfg={cfg} />

      {fields.status && (
        <p className="text-sm opacity-50 mb-8 -mt-4" style={{ color: cfg.textColor }}>
          Status: {fields.status === 'complete' ? 'Complete' : 'In progress'}
        </p>
      )}

      <NotesSection
        mode={fields.notes}
        inlineContent={file.content}
        notesPath={fields.notes_path}
        noteRelativePath={file.relativePath}
        cfg={cfg}
      />
    </DocumentShell>
  )
}
