'use client'

/**
 * Graph.tsx — interactive force-directed graph using react-force-graph-2d.
 *
 * Centering contract
 * ──────────────────
 * • Base is pinned at simulation origin (fx:0, fy:0).
 * • Built-in pan/zoom interactions are disabled so the user can never drift
 *   the view away from origin.
 * • A custom wheel handler calls graphRef.zoom(k) which react-force-graph
 *   maps to d3.scaleTo centered on the canvas midpoint — i.e. on Ryan Li.
 * • A node click first calls centerAt(node.x, node.y) then zoom(60) to
 *   fly directly to that node before navigating.
 */

import { useRef, useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import {
  categoryConfig, defaultConfig,
  rootNodeColor, rootNodeImage, rootPageColor,
} from '../../config/categories'
import type { GraphNode, GraphLink } from '@/lib/vault'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false }) as any

interface Props {
  nodes: GraphNode[]
  links: GraphLink[]
}

interface Overlay {
  color:   string
  opacity: number
}

// ── Image cache ────────────────────────────────────────────────────────────
// Keyed by URL. Values: HTMLImageElement (loaded) | 'loading' | 'error'.
type ImageCacheEntry = HTMLImageElement | 'loading' | 'error'
const globalImageCache = new Map<string, ImageCacheEntry>()

/**
 * Returns a loaded HTMLImageElement for `url`, or null while loading/failed.
 * Side-effect: starts the fetch if not already in the cache.
 * `onLoad` is called when a new image finishes loading (to prod the canvas).
 */
function getCachedImage(
  url: string,
  onLoad: () => void,
): HTMLImageElement | null {
  const cached = globalImageCache.get(url)
  if (cached instanceof HTMLImageElement) return cached
  if (cached === 'loading' || cached === 'error') return null

  globalImageCache.set(url, 'loading')
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload  = () => { globalImageCache.set(url, img); onLoad() }
  img.onerror = () => globalImageCache.set(url, 'error')
  img.src = url
  return null
}

// ── Pure helpers (no hooks) ────────────────────────────────────────────────

function getNodeColor(node: GraphNode): string {
  if (node.type === 'root') return rootNodeColor
  if (node.type === 'category') {
    return (node.slug ? (categoryConfig[node.slug] ?? defaultConfig) : defaultConfig).nodeColor
  }
  if (node.category) return (categoryConfig[node.category] ?? defaultConfig).pageColor
  return rootPageColor
}

/** Returns the configured image URL for this node, or null for flat colour. */
function getNodeImageUrl(node: GraphNode): string | null {
  if (node.type === 'root') return rootNodeImage
  if (node.type === 'category' && node.slug)
    return categoryConfig[node.slug]?.nodeImage ?? null
  if (node.type === 'page' && node.category)
    return categoryConfig[node.category]?.pageImage ?? null
  return null
}

/**
 * Draws a circular image fill clipped to the node circle.
 * Scales the image to cover (centre-crop) the circle area.
 */
function drawImageNode(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  radius: number,
) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 2 * Math.PI)
  ctx.clip()

  // Cover-scale: fill the circle without distorting
  const d   = radius * 2
  const iw  = img.naturalWidth
  const ih  = img.naturalHeight
  const scale = Math.max(d / iw, d / ih)
  const dw  = iw * scale
  const dh  = ih * scale
  ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh)
  ctx.restore()
}

function getDestinationBg(node: GraphNode): string {
  if (node.type === 'root') return '#0d0b1e'
  if (node.type === 'category' && node.slug)
    return (categoryConfig[node.slug] ?? defaultConfig).bgColor
  if (node.type === 'page' && node.category)
    return (categoryConfig[node.category] ?? defaultConfig).bgColor
  return defaultConfig.bgColor
}

function getTargetUrl(node: GraphNode): string {
  if (node.type === 'root') return '/about'
  if (node.type === 'category' && node.slug) return `/${node.slug}`
  if (node.type === 'page' && node.slug)
    return node.category ? `/${node.category}/${node.slug}` : '/about'
  return '/'
}

function getLinkColor(node: GraphNode): string {
  if (node.type === 'category' && node.slug)
    return (categoryConfig[node.slug] ?? defaultConfig).nodeColor + '55'
  return 'rgba(139, 92, 246, 0.25)'
}

// ── Component ──────────────────────────────────────────────────────────────

export default function Graph({ nodes, links }: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graphRef     = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const router       = useRouter()

  // Tracks current zoom so the wheel handler can accumulate it
  const zoomLevel    = useRef(2.5)
  // Prevents the wheel handler from fighting the navigation zoom
  const isNavigating = useRef(false)

  const [dims, setDims]         = useState({ w: 800, h: 600 })
  const [ready, setReady]       = useState(false)
  const [overlay, setOverlay]   = useState<Overlay | null>(null)
  // Bump this counter whenever an image finishes loading so the canvas repaints
  const [, setImageTick] = useState(0)
  const triggerRepaint = useCallback(() => setImageTick(n => n + 1), [])

  // ── Window resize ────────────────────────────────────────────────────────
  useEffect(() => {
    const update = () => setDims({ w: window.innerWidth, h: window.innerHeight })
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // ── Custom scroll-wheel zoom (always centred on Ryan Li) ─────────────────
  // We attach this ourselves because enableZoomInteraction={false} disables
  // the library's built-in scroll handler.  graphRef.zoom(k) zooms toward
  // the canvas midpoint — where Ryan Li lives after the initial centerAt.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (isNavigating.current || !graphRef.current) return
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
      zoomLevel.current = Math.max(0.4, Math.min(14, zoomLevel.current * factor))
      graphRef.current.zoom(zoomLevel.current, 90)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, []) // empty dep — graphRef / isNavigating are refs, not state

  // ── Node click with zoom animation ──────────────────────────────────────
  const handleNodeClick = useCallback((node: GraphNode) => {
    if (!graphRef.current || isNavigating.current) return
    
    isNavigating.current = true
    const bg = getDestinationBg(node)
    
    // Start overlay fade
    setOverlay({ color: bg, opacity: 0 })
    
    // Center on the node
    graphRef.current.centerAt(node.x, node.y, 400)
    
    // After centering, zoom in dramatically
    setTimeout(() => {
      if (!graphRef.current) return
      graphRef.current.zoom(60, 800)
      // Fade overlay to full during zoom
      setOverlay({ color: bg, opacity: 1 })
    }, 420)
    
    // Navigate after zoom completes
    setTimeout(() => {
      router.push(getTargetUrl(node))
    }, 1320)
  }, [router])
  
  // ── Cursor ───────────────────────────────────────────────────────────────
  const handleNodeHover = useCallback(() => {
    // No hover feedback
  }, [])

  // ── Node drag handler (keep root pinned) ─────────────────────────────────
  const handleNodeDragEnd = useCallback((node: GraphNode) => {
    if (node.type === 'root') {
      // Keep root pinned at origin
      node.fx = 0
      node.fy = 0
    } else {
      // Unfix other nodes so they can move freely
      node.fx = undefined
      node.fy = undefined
    }
  }, [])

  // ── Node painter ─────────────────────────────────────────────────────────
  const paintNode = useCallback((
    node: GraphNode,
    ctx: CanvasRenderingContext2D,
    globalScale: number,
  ) => {
    const x      = node.x ?? 0
    const y      = node.y ?? 0
    const color  = getNodeColor(node)
    const radius = node.type === 'root' ? 14 : node.type === 'category' ? 9 : 5.5

    // ── Glow halo (always, even for image nodes) ──────────────────────
    if (node.type !== 'page') {
      const haloR = radius * 2.8
      const g = ctx.createRadialGradient(x, y, radius * 0.3, x, y, haloR)
      g.addColorStop(0, color + 'aa')
      g.addColorStop(1, 'transparent')
      ctx.beginPath()
      ctx.arc(x, y, haloR, 0, 2 * Math.PI)
      ctx.fillStyle = g
      ctx.fill()
    }

    // ── Circle fill: image or flat colour ────────────────────────────
    const imageUrl = getNodeImageUrl(node)
    const img      = imageUrl ? getCachedImage(imageUrl, triggerRepaint) : null

    if (img) {
      drawImageNode(ctx, img, x, y, radius)
    } else {
      // Flat colour (also shown while image is still loading)
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, 2 * Math.PI)
      ctx.fillStyle = color
      ctx.fill()
    }

    // ── Border ring ───────────────────────────────────────────────────
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, 2 * Math.PI)
    ctx.lineWidth    = node.type === 'root' ? 2.5 : 1
    ctx.strokeStyle  = img ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.18)'
    ctx.stroke()

    // ── Label ─────────────────────────────────────────────────────────
    const showLabel =
      node.type === 'root' || node.type === 'category' || node.type === 'page'

    if (showLabel) {
      const maxW     = node.type === 'root' ? 80 : node.type === 'category' ? 70 : 60
      const fontSize = Math.max(3.5, Math.min(11, 13 / globalScale))
      ctx.font         = `${node.type === 'root' ? 600 : 400} ${fontSize}px "Inter", system-ui, sans-serif`
      ctx.textAlign    = 'center'
      ctx.textBaseline = 'top'
      // Shadow pass
      ctx.fillStyle = 'rgba(13, 11, 30, 0.75)'
      for (const [dx, dy] of [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] as const) {
        ctx.fillText(node.name, x + dx, y + radius + 3 + dy, maxW)
      }
      ctx.fillStyle = node.type === 'root' ? '#ffffff' : 'rgba(255,255,255,0.88)'
      ctx.fillText(node.name, x, y + radius + 3, maxW)
    }
  }, [triggerRepaint])

  // ── Link color ───────────────────────────────────────────────────────────
  const paintLink = useCallback(
    (link: { source: GraphNode; target: GraphNode }) =>
      getLinkColor(link.source as GraphNode),
    [],
  )

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <ForceGraph2D
        ref={graphRef}
        graphData={{ nodes, links }}
        width={dims.w}
        height={dims.h}
        backgroundColor="#0d0b1e"
        nodeRelSize={1}
        nodeCanvasObject={paintNode}
        linkColor={paintLink}
        linkWidth={1.2}
        linkDistance={350}
        chargeStrength={-1200}
        d3AlphaDecay={0.01}
        d3VelocityDecay={0.2}
        onNodeClick={handleNodeClick}
        onNodeHover={handleNodeHover}
        onNodeDragEnd={handleNodeDragEnd}
        enableNodeDrag={true}
        enableZoomInteraction={false}
        enablePanInteraction={false}
        warmupTicks={100}
        cooldownTicks={180}
        onEngineStop={() => {
          if (!ready && graphRef.current) {
            graphRef.current.centerAt(0, 0, 0)
            graphRef.current.zoom(zoomLevel.current, 0)
            setReady(true)
          }
        }}
      />
      
      {overlay && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: overlay.color,
            opacity: overlay.opacity,
            pointerEvents: 'none',
            transition: 'opacity 800ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        />
      )}
    </div>
  )
}
