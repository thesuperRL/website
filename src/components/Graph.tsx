'use client'

import dynamic from 'next/dynamic'
import { useRef, useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import type { ComponentType, RefObject } from 'react'
import type { GraphNode, GraphLink, GraphData } from '@/lib/vault'
import { forceCollide } from 'd3-force'
import CRLNode from './CRLNode'

// Resolved node shape inside the d3 simulation.
interface SimNode { x?: number; y?: number; vx?: number; vy?: number }

// Minimal imperative API we use from the graph instance.
interface GraphInstance {
  d3Force(name: string): {
    distance(fn: (l: GraphLink) => number): void
    strength(v: number): void
    links(): Array<{ source: SimNode; target: SimNode }>
  } | undefined
  d3Force(name: string, force: null | object): void
}

// Props subset we actually pass to the component.
// React 19 accepts ref as a plain prop on any function component.
interface FGProps {
  ref?: RefObject<GraphInstance | null>
  graphData: { nodes: GraphNode[]; links: GraphLink[] }
  width: number
  height: number
  backgroundColor: string
  nodeCanvasObject: (node: object, ctx: CanvasRenderingContext2D, scale: number) => void
  nodeCanvasObjectMode: () => string
  nodePointerAreaPaint: (node: object, color: string, ctx: CanvasRenderingContext2D) => void
  onNodeClick: (node: object) => void
  linkColor: (link: unknown) => string
  linkWidth: (link: unknown) => number
  onEngineStart: () => void
  cooldownTicks: number
  d3VelocityDecay: number
  nodeRelSize: number
  enableNodeDrag: boolean
}

// react-force-graph-2d is browser-only (canvas + WebGL); SSR must be skipped.
// Library TS types do not match our usage so we declare the shape we need.
const ForceGraph = dynamic(
  () => import('react-force-graph-2d'),
  { ssr: false },
) as unknown as ComponentType<FGProps>

// ---------------------------------------------------------------------------
// Visual constants
// ---------------------------------------------------------------------------

const BG = '#0d0b1e'

const NODE_COLOR: Record<GraphNode['type'], string> = {
  root: '#ffffff',
  category: '#7c4dff',
  page: '#94a3b8',
}

const LABEL_COLOR: Record<GraphNode['type'], string> = {
  root: '#0d0b1e',
  category: '#e2e8f0',
  page: '#94a3b8',
}

function nodeR(type: GraphNode['type']): number {
  if (type === 'root') return 23
  if (type === 'category') return 13
  return 7
}

// ---------------------------------------------------------------------------
// Canvas node painter
// ---------------------------------------------------------------------------

function paintNode(
  node: object,
  ctx: CanvasRenderingContext2D,
  scale: number,
) {
  const n = node as GraphNode & { x?: number; y?: number }
  const x = n.x ?? 0
  const y = n.y ?? 0
  if (!isFinite(x) || !isFinite(y)) return
  if (n.type === 'root') return  // rendered as DOM overlay
  const r = nodeR(n.type)


  // Main circle
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.fillStyle = NODE_COLOR[n.type]
  ctx.fill()

  // Label
  const fontSize = Math.max(3, 10 / scale)
  ctx.font = `${fontSize}px Inter, sans-serif`
  ctx.textAlign = 'center'
  const label = n.name.length > 22 ? n.name.slice(0, 20) + '\u2026' : n.name
  ctx.fillStyle = LABEL_COLOR[n.type]
  ctx.textBaseline = 'top'
  ctx.fillText(label, x, y + r + 2)
}

// Slightly enlarged hit area so small nodes are easy to click.
function paintHitArea(node: object, color: string, ctx: CanvasRenderingContext2D) {
  const n = node as GraphNode & { x?: number; y?: number }
  const x = n.x ?? 0
  const y = n.y ?? 0
  if (!isFinite(x) || !isFinite(y)) return
  if (n.type === 'root') return  // DOM overlay captures clicks
  ctx.beginPath()
  ctx.arc(x, y, nodeR(n.type) + 6, 0, 2 * Math.PI)
  ctx.fillStyle = color
  ctx.fill()
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function Graph({ nodes, links }: GraphData) {
  const router = useRouter()
  const graphRef = useRef<GraphInstance>(null)
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null)

  useEffect(() => {
    const update = () => setDims({ width: window.innerWidth, height: window.innerHeight })
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // Configure d3 forces once the engine initialises.
  const handleEngineStart = useCallback(() => {
    const g = graphRef.current
    if (!g) return

    // Snapshot resolved link endpoints BEFORE removing the built-in link force.
    const simLinks = g.d3Force('link')?.links() ?? []

    // Remove the default spring force entirely — no bidirectional pull.
    g.d3Force('link', null)

    // One-sided max-length constraint: only pulls nodes inward when they exceed
    // the cap. Below the cap the link is slack and exerts zero force.
    const CAP = 560
    g.d3Force('link-cap', (alpha: number) => {
      for (const { source: s, target: t } of simLinks) {
        const dx = (t.x ?? 0) - (s.x ?? 0)
        const dy = (t.y ?? 0) - (s.y ?? 0)
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d <= CAP) continue
        const pull = (d - CAP) / d * alpha * 0.5
        s.vx = (s.vx ?? 0) + dx * pull
        s.vy = (s.vy ?? 0) + dy * pull
        t.vx = (t.vx ?? 0) - dx * pull
        t.vy = (t.vy ?? 0) - dy * pull
      }
    })

    // Strong charge: every node pushes every other node away.
    g.d3Force('charge')?.strength(-2400)

    // Remove default centering force; CRL is pinned at (0,0) instead.
    g.d3Force('center', null)

    // Hard collision: circles + label text area never touch.
    g.d3Force('collide', forceCollide((node: unknown) => {
      const n = node as GraphNode
      if (n.type === 'root') return 45
      if (n.type === 'category') return 60
      return 48
    }).strength(1).iterations(4))
  }, [])


  const handleNodeClick = useCallback(
    (node: object) => {
      const n = node as GraphNode
      // Root click handled by the DOM CRL overlay button.
      if (n.type === 'category' && n.slug) router.push(`/${n.slug}`)
      else if (n.type === 'page' && n.category && n.slug) router.push(`/${n.category}/${n.slug}`)
    },
    [router],
  )

  if (!dims) return null

  return (
    <div style={{ width: dims.width, height: dims.height, position: 'relative' }}>
      <ForceGraph
        ref={graphRef}
        graphData={{ nodes, links }}
        width={dims.width}
        height={dims.height}
        backgroundColor={BG}
        nodeCanvasObject={paintNode}
        nodeCanvasObjectMode={() => 'replace'}
        nodePointerAreaPaint={paintHitArea}
        onNodeClick={handleNodeClick}
        linkColor={(l: unknown) =>
          (l as GraphLink).kind === 'wikilink'
            ? 'rgba(124,77,255,0.55)'
            : 'rgba(100,100,140,0.3)'
        }
        linkWidth={(l: unknown) => ((l as GraphLink).kind === 'wikilink' ? 1.5 : 1)}
        onEngineStart={handleEngineStart}
        cooldownTicks={300}
        d3VelocityDecay={0.35}
        nodeRelSize={1}
        enableNodeDrag
      />
      {/* DOM CRL overlay — visually identical to the orbit view's center node.
          pointer-events-none on the wrapper passes canvas clicks through for other nodes. */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <div style={{ pointerEvents: 'auto' }}>
          <CRLNode onClick={() => router.push('/about')} />
        </div>
      </div>
    </div>
  )
}
