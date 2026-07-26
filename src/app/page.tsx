import { buildGraphData, getCategories } from '@/lib/vault'
import Graph from '@/components/Graph'

// Always read fresh vault state; no static generation for the graph.
export const dynamic = 'force-dynamic'

export default function Home() {
  const categories = getCategories()
  const { nodes, links } = buildGraphData(categories)
  return (
    <main className="w-screen h-screen overflow-hidden">
      <Graph nodes={nodes} links={links} />
    </main>
  )
}
