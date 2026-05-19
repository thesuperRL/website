import { getCategories, getRootFiles, buildGraphData } from '@/lib/vault'
import Graph from '@/components/Graph'

export const dynamic = 'force-dynamic'

export default function HomePage() {
  const categories = getCategories()
  const rootFiles  = getRootFiles()
  const { nodes, links } = buildGraphData(categories, rootFiles)

  return (
    <main className="w-screen h-dvh overflow-hidden bg-[#0d0b1e] relative">
      <Graph nodes={nodes} links={links} />

      {/* Hint */}
      <p className="absolute bottom-5 left-1/2 -translate-x-1/2 text-slate-600 text-xs tracking-widest pointer-events-none select-none uppercase">
        Click a node to explore
      </p>

      {/* Site name watermark */}
      <span className="absolute top-5 left-6 text-white/20 text-sm font-semibold tracking-wider select-none pointer-events-none">
        Ryan Li
      </span>
    </main>
  )
}
