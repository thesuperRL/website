import type { VaultFrontmatter } from '@/lib/vault'

export type DocumentType = 'paper-replication' | 'default'

export type NotesMode = 'inline' | 'embed' | 'pdf'

export interface PaperReplicationFields {
  paper:       string
  replication?: string
  status?:     'in-progress' | 'complete'
  notes:       NotesMode
  notes_path?: string
}

export function resolveDocumentType(fm: VaultFrontmatter): DocumentType {
  if (fm.type === 'paper-replication') return 'paper-replication'
  return 'default'
}

export function parsePaperReplication(fm: VaultFrontmatter): PaperReplicationFields | null {
  if (resolveDocumentType(fm) !== 'paper-replication') return null
  if (typeof fm.paper !== 'string' || !fm.paper.trim()) return null

  const notes: NotesMode =
    fm.notes === 'embed' || fm.notes === 'pdf' ? fm.notes : 'inline'

  return {
    paper: fm.paper.trim(),
    replication:
      typeof fm.replication === 'string' && fm.replication.trim()
        ? fm.replication.trim()
        : undefined,
    status:
      fm.status === 'in-progress' || fm.status === 'complete'
        ? fm.status
        : undefined,
    notes,
    notes_path:
      typeof fm.notes_path === 'string' && fm.notes_path.trim()
        ? fm.notes_path.trim()
        : undefined,
  }
}
