import { getRootFile } from '@/lib/vault'
import MarkdownContent from '@/components/MarkdownContent'
import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'About' }

export default function AboutPage() {
  const file = getRootFile('ryan-li')

  return (
    <div className="min-h-dvh bg-[#0d0b1e] page-enter">
      {/* Nav bar */}
      <header className="sticky top-0 z-10 bg-[#0d0b1e]/80 backdrop-blur border-b border-white/5">
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center">
          <Link
            href="/"
            className="flex items-center gap-2 text-slate-400 hover:text-violet-400 transition-colors text-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Graph
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-14">
        <h1 className="text-5xl font-bold text-white mb-3 tracking-tight">
          {file?.title ?? 'Ryan Li'}
        </h1>

        {file?.created && (
          <p className="text-slate-500 text-sm mb-10">{file.created}</p>
        )}

        {file?.content ? (
          <MarkdownContent content={file.content} noteRelativePath={file.relativePath} />
        ) : (
          <p className="text-slate-500 italic">
            Add content to <code className="text-violet-400">Ryan Li.md</code> in your vault to populate this page.
          </p>
        )}
      </main>
    </div>
  )
}
