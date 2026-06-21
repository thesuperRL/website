import { getCategories, getRootFiles, buildGraphData } from '@/lib/vault'
import Graph from '@/components/Graph'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default function HomePage() {
  const categories = getCategories()
  const rootFiles  = getRootFiles()
  const { nodes, links } = buildGraphData(categories, rootFiles)

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0d0b1e]">
      <Graph nodes={nodes} links={links} />

      <Link
        href="/about"
        className="absolute top-5 left-6 text-sm font-semibold tracking-wider text-white/20 transition-colors hover:text-white/50"
      >
        Ryan Li
      </Link>

      <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 text-xs tracking-widest text-slate-600 uppercase select-none">
        Click a node to explore
      </p>
    </main>
  )
}
