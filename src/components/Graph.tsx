'use client'

import dynamic from 'next/dynamic'
import { useRef, useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import type { ComponentType, RefObject } from 'react'
import type { GraphNode, GraphLink, GraphData } from '@/lib/vault'
import { forceCollide, forceManyBody } from 'd3-force'

// Resolved node shape inside the d3 simulation.
interface SimNode { x?: number; y?: number; vx?: number; vy?: number }

// Minimal imperative API we use from the graph instance.
interface GraphInstance {
  d3Force(name: string): {
    links(): Array<{ source: SimNode; target: SimNode }>
  } | undefined
  d3Force(name: string, force: null | object): void
  zoom(level: number, duration?: number): void
  centerAt(x: number, y: number, duration?: number): void
  d3ReheatSimulation(): void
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
  onEngineStop: () => void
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
  if (n.type === 'root') {
    const r = nodeR('root')
    // Glow
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5)
    grd.addColorStop(0, 'rgba(124,77,255,0.35)')
    grd.addColorStop(1, 'rgba(124,77,255,0)')
    ctx.beginPath()
    ctx.arc(x, y, r * 2.5, 0, 2 * Math.PI)
    ctx.fillStyle = grd
    ctx.fill()
    // Circle
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    // Label
    ctx.font = `bold ${Math.round(r * 0.5)}px Inter, sans-serif`
    ctx.fillStyle = '#0d0b1e'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CRL', x, y)
    return
  }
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
  if (n.type === 'root') {
    ctx.beginPath()
    ctx.arc(x, y, nodeR('root') + 6, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
    return
  }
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
  // Prevent double-configuration across onEngineStart + useEffect retries.
  const configuredRef = useRef(false)

  useEffect(() => {
    const update = () => setDims({ width: window.innerWidth, height: window.innerHeight })
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // Configure custom d3 forces.  Must run after react-force-graph-2d has called
  // forceLink.initialize() so that link.source/target are node objects, not strings.
  const configure = useCallback(() => {
    const g = graphRef.current
    if (!g || configuredRef.current) return false
    const simLinks = g.d3Force('link')?.links()
    // If links haven't been resolved yet, bail and let the retry handle it.
    if (!simLinks || simLinks.length === 0) return false

    configuredRef.current = true

    // Replace default spring with a one-sided cap: pulls connected nodes inward
    // only when they exceed CAP world units; zero force below that.
    g.d3Force('link', null)
    const CAP = 5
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
    g.d3Force('charge', forceManyBody().strength(-1200).distanceMin(1))
    // Remove default center force; CRL is anchored at (0,0) instead.
    g.d3Force('center', null)
    // Collision radius 70: prevents both circle and label overlap.
    g.d3Force('collide', forceCollide(() => 70).strength(1).iterations(10))
    // Restart so the new forces take effect immediately.
    g.d3ReheatSimulation()
    return true
  }, [])

  // Primary attempt: fires when the engine first starts (ref should be set by now).
  const handleEngineStart = useCallback(() => { configure() }, [configure])

  // Fallback retries in case the ref or links weren't ready at onEngineStart time.
  useEffect(() => {
    if (!dims) return
    const ts = [50, 150, 400].map(ms => setTimeout(() => { configure() }, ms))
    return () => ts.forEach(clearTimeout)
  }, [dims, configure])

  const handleEngineStop = useCallback(() => {
    const g = graphRef.current
    if (!g) return
    g.centerAt(0, 0, 0)
    g.zoom(1.5, 0)
  }, [])

  const handleNodeClick = useCallback(
    (node: object) => {
      const n = node as GraphNode
      if (n.type === 'root') router.push('/about')
      else if (n.type === 'category' && n.slug) router.push(`/${n.slug}`)
      else if (n.type === 'page' && n.category && n.slug) router.push(`/${n.category}/${n.slug}`)
    },
    [router],
  )

  if (!dims) return null

  return (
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
      onEngineStop={handleEngineStop}
      cooldownTicks={300}
      d3VelocityDecay={0.4}
      nodeRelSize={1}
      enableNodeDrag
    />
  )
}
