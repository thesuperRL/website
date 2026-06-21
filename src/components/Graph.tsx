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

import { useRef, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { forceCollide, type Force } from 'd3-force'
import {
  PROFILE_NODE_GRAPH_RADIUS,
  PROFILE_NODE_STROKE_PX,
  GRAPH_DEFAULT_ZOOM,
} from '../../config/profileNode'
import {
  categoryConfig, defaultConfig,
  rootNodeColor, rootNodeImage, rootPageColor,
} from '../../config/categories'
import { drawProfileCenterNode } from '@/lib/drawProfileCenterNode'
import {
  animateGraphNodesRetract,
  getNodeAlpha,
} from '@/lib/graphCenterTransition'
import {
  consumeCenterTransitionEnter,
  peekCenterTransitionEnter,
} from '../../config/centerTransition'
import { useCenterTransition } from '@/context/CenterTransitionContext'
import { categoryEmergenceColor } from '@/components/CenterTransitionOverlay'
import type { GraphNode, GraphLink } from '@/lib/vault'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false }) as any

/** Zoomed-out scale → largest label layout in graph coordinates. */
const MIN_GLOBAL_SCALE   = 0.4
const UNLINKED_REPEL_STRENGTH = 4000  // inverse-square repulsion between unlinked pairs
const LINK_DISTANCE             = 60   // spring rest length for every linked edge
const LINK_STRENGTH_DEFAULT     = 0.9  // category ↔ page
const LINK_STRENGTH_ROOT_CHILD  = 0.35 // weaker: root is pinned, so the child absorbs the full pull
const COLLISION_GAP      = 20   // min px between node edges
const COLLISION_STRENGTH = 1
const COLLISION_ITERS    = 16
const WARMUP_TICKS       = 18   // brief pin at seed layout (was 120)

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

function withLinkAlpha(base: string, alpha: number): string {
  if (alpha >= 0.98) return base
  if (alpha < 0.04) return 'rgba(0,0,0,0)'

  const rgba = base.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/)
  if (rgba) {
    const [, r, g, b, a] = rgba
    return `rgba(${r},${g},${b},${parseFloat(a) * alpha})`
  }

  if (base.length === 9 && base.startsWith('#')) {
    const r = parseInt(base.slice(1, 3), 16)
    const g = parseInt(base.slice(3, 5), 16)
    const b = parseInt(base.slice(5, 7), 16)
    const a = parseInt(base.slice(7, 9), 16) / 255
    return `rgba(${r},${g},${b},${a * alpha})`
  }

  return base
}

interface LabelLayout {
  radius:     number
  fontSize:   number
  fontWeight: number
  lines:      string[]
  lineHeight: number
}

function maxLineWidth(node: GraphNode, fontSize: number): number {
  const em = node.type === 'root' ? 10 : node.type === 'category' ? 9 : 8
  return fontSize * em
}

/** Split a single token that exceeds the line width (no spaces). */
function breakLongToken(
  ctx: CanvasRenderingContext2D,
  token: string,
  maxW: number,
): string[] {
  if (ctx.measureText(token).width <= maxW) return [token]
  const parts: string[] = []
  let cur = ''
  for (const ch of token) {
    const next = cur + ch
    if (ctx.measureText(next).width <= maxW || cur === '') cur = next
    else { parts.push(cur); cur = ch }
  }
  if (cur) parts.push(cur)
  return parts
}

/** Word-wrap + explicit `\n` line breaks. */
function wrapLabelLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    const words = paragraph.trim() ? paragraph.trim().split(/\s+/) : []
    if (words.length === 0) {
      if (text.includes('\n')) lines.push('')
      continue
    }
    let current = ''
    for (const word of words) {
      for (const chunk of breakLongToken(ctx, word, maxW)) {
        const candidate = current ? `${current} ${chunk}` : chunk
        if (!current || ctx.measureText(candidate).width <= maxW) current = candidate
        else { lines.push(current); current = chunk }
      }
    }
    if (current) lines.push(current)
  }
  return lines.length > 0 ? lines : ['']
}

function labelBlockHeight(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  lineHeight: number,
  fontSize: number,
): number {
  if (lines.length <= 1) {
    const m = ctx.measureText(lines[0] ?? '')
    return (m.actualBoundingBoxAscent ?? fontSize * 0.78) +
           (m.actualBoundingBoxDescent ?? fontSize * 0.22)
  }
  return (lines.length - 1) * lineHeight + fontSize * 0.9
}

function measureBodyRadius(
  ctx: CanvasRenderingContext2D,
  node: GraphNode,
  globalScale: number,
): number {
  const showLabel =
    node.type === 'root' || node.type === 'category' || node.type === 'page'
  const defaultRadius =
    node.type === 'root' ? PROFILE_NODE_GRAPH_RADIUS : node.type === 'category' ? 9 : 5.5
  return showLabel
    ? layoutNodeLabel(ctx, node, globalScale).radius
    : defaultRadius
}

/** Radius used for drawing and pointer hit-testing. */
function getDisplayRadius(
  ctx: CanvasRenderingContext2D,
  node: GraphNode,
  globalScale: number,
): number {
  const r = measureBodyRadius(ctx, node, globalScale)
  if (node.type === 'root' && node.visualR != null) return node.visualR
  return r
}

function layoutNodeLabel(
  ctx: CanvasRenderingContext2D,
  node: GraphNode,
  globalScale: number,
): LabelLayout {
  const baseSize   = node.type === 'root' ? 14 : node.type === 'category' ? 9 : 7
  const fontWeight = node.type === 'root' ? 600 : 400
  const fontSize   = Math.max(4, Math.min(baseSize, 14 / globalScale))

  ctx.font = `${fontWeight} ${fontSize}px "Inter", system-ui, sans-serif`
  const maxW       = maxLineWidth(node, fontSize)
  const lines      = wrapLabelLines(ctx, node.name, maxW)
  const lineHeight = fontSize * 1.2
  let widest = 0
  for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width)
  const textH  = labelBlockHeight(ctx, lines, lineHeight, fontSize)
  const pad    = fontSize * 0.5
  const radius = Math.max(widest, textH) / 2 + pad

  return { radius, fontSize, fontWeight, lines, lineHeight }
}

function assignNodeMetrics(nodes: GraphNode[]): void {
  if (typeof document === 'undefined') return
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return

  const bodyR = new Map<string, number>()
  for (const node of nodes) {
    bodyR.set(node.id, measureBodyRadius(ctx, node, MIN_GLOBAL_SCALE))
  }

  for (const node of nodes) {
    let r = bodyR.get(node.id) ?? 8
    if (node.type === 'root') {
      r = PROFILE_NODE_GRAPH_RADIUS
    }
    node.visualR    = r
    const stroke    = node.type === 'root' ? PROFILE_NODE_STROKE_PX : 1
    node.collisionR = r + stroke + COLLISION_GAP / 2
    node.val        = r * r
  }
}

/** Radial layout so the simulation does not spin up from a stacked origin. */
function seedInitialPositions(nodes: GraphNode[], links: GraphLink[]): void {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const root = byId.get('ryan-li')
  if (!root) return

  root.x  = 0
  root.y  = 0
  root.fx = 0
  root.fy = 0
  root.vx = 0
  root.vy = 0

  const childrenOf = new Map<string, string[]>()
  for (const link of links) {
    const source = linkEndpointId(link.source as string | GraphNode)
    const target = linkEndpointId(link.target as string | GraphNode)
    if (!childrenOf.has(source)) childrenOf.set(source, [])
    childrenOf.get(source)!.push(target)
  }

  const orbit1 = childrenOf.get('ryan-li') ?? []
  const R1 = LINK_DISTANCE
  const golden = Math.PI * (3 - Math.sqrt(5))
  orbit1.forEach((id, i) => {
    const node = byId.get(id)
    if (!node) return
    const angle = i * golden - Math.PI / 2
    node.x = Math.cos(angle) * R1
    node.y = Math.sin(angle) * R1
    node.vx = 0
    node.vy = 0
  })

  for (const parentId of orbit1) {
    const kids = childrenOf.get(parentId) ?? []
    const parent = byId.get(parentId)
    if (!parent || kids.length === 0) continue
    const px = parent.x ?? 0
    const py = parent.y ?? 0
    const pDist = Math.hypot(px, py) || 1
    // Always place pages further from origin than their parent (never inward)
    const outX = px / pDist
    const outY = py / pDist
    const R2 = LINK_DISTANCE
    const spread = Math.min(Math.PI / 3, kids.length * 0.28)
    kids.forEach((id, i) => {
      const node = byId.get(id)
      if (!node) return
      const t = kids.length === 1 ? 0 : (i / (kids.length - 1) - 0.5) * spread
      const cos = Math.cos(t)
      const sin = Math.sin(t)
      const dx = outX * cos - outY * sin
      const dy = outX * sin + outY * cos
      node.x = px + dx * R2
      node.y = py + dy * R2
      node.vx = 0
      node.vy = 0
    })
  }
}

function linkEndpointId(value: string | GraphNode): string {
  if (typeof value === 'object' && value !== null && 'id' in value) return value.id
  return String(value)
}

function linkKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`
}

function buildLinkAdjacency(links: GraphLink[]): Set<string> {
  const adjacent = new Set<string>()
  for (const link of links) {
    adjacent.add(linkKey(
      linkEndpointId(link.source as string | GraphNode),
      linkEndpointId(link.target as string | GraphNode),
    ))
  }
  return adjacent
}

function targetLinkDistance(_link: GraphLink): number {
  return LINK_DISTANCE
}

/** Root is pinned — full spring strength on the free child feels like extra center pull. */
function targetLinkStrength(link: GraphLink): number {
  const src = linkEndpointId(link.source as string | GraphNode)
  if (src === 'ryan-li') return LINK_STRENGTH_ROOT_CHILD
  return LINK_STRENGTH_DEFAULT
}

interface ResolvedTreeLink {
  parent:   GraphNode
  child:    GraphNode
  distance: number
  strength: number
  fromRoot: boolean
}

function resolveTreeLinks(links: GraphLink[], nodes: GraphNode[]): ResolvedTreeLink[] {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const resolved: ResolvedTreeLink[] = []

  for (const link of links) {
    const srcId = linkEndpointId(link.source as string | GraphNode)
    const tgtId = linkEndpointId(link.target as string | GraphNode)
    const parent =
      (typeof link.source === 'object' ? link.source : byId.get(srcId)) as GraphNode | undefined
    const child =
      (typeof link.target === 'object' ? link.target : byId.get(tgtId)) as GraphNode | undefined
    if (!parent || !child) continue

    resolved.push({
      parent,
      child,
      distance: targetLinkDistance(link),
      strength: targetLinkStrength(link),
      fromRoot: srcId === 'ryan-li',
    })
  }

  return resolved
}

/** Ideal child position: always outward from the origin, never between parent and root. */
function idealChildPosition(
  parent: GraphNode,
  child: GraphNode,
  distance: number,
  fromRoot: boolean,
): { x: number; y: number } {
  const px = parent.x ?? 0
  const py = parent.y ?? 0
  const cx = child.x ?? 0
  const cy = child.y ?? 0

  if (fromRoot) {
    const cDist = Math.hypot(cx, cy) || 1
    return { x: (cx / cDist) * distance, y: (cy / cDist) * distance }
  }

  const pDist = Math.hypot(px, py)
  if (pDist < 1) {
    const cDist = Math.hypot(cx, cy) || 1
    return { x: px + (cx / cDist) * distance, y: py + (cy / cDist) * distance }
  }

  const outX = px / pDist
  const outY = py / pDist
  return { x: px + outX * distance, y: py + outY * distance }
}

/**
 * Tree springs: parent→child rest position is radially outward from the origin.
 * d3 forceLink pulls along the straight parent–child chord, which bends subtrees inward.
 */
function forceTreeLinks(treeLinks: ResolvedTreeLink[]): Force<GraphNode, undefined> {
  function force(alpha: number) {
    for (const { parent, child, distance, strength, fromRoot } of treeLinks) {
      if (isNodeFixed(parent) && isNodeFixed(child)) continue

      const { x: ix, y: iy } = idealChildPosition(parent, child, distance, fromRoot)
      const cx = child.x ?? 0
      const cy = child.y ?? 0
      const dx = ix - cx
      const dy = iy - cy
      const gap = Math.hypot(dx, dy) || 1
      const pull = strength * alpha * (gap / distance)
      const fx = (dx / gap) * pull
      const fy = (dy / gap) * pull

      if (!isNodeFixed(child)) {
        child.vx = (child.vx ?? 0) + fx
        child.vy = (child.vy ?? 0) + fy
      }
    }
  }

  force.initialize = () => {}
  return force
}

function isNodeFixed(node: GraphNode): boolean {
  return node.fx != null && node.fy != null
}

/**
 * Simple inverse-square repulsion between unlinked pairs (linked pairs use tree springs).
 */
function forceSimpleRepel(
  adjacent: Set<string>,
  strength: number,
): Force<GraphNode, undefined> {
  let nodes: GraphNode[] = []

  function force(alpha: number) {
    const n = nodes.length
    for (let i = 0; i < n; i++) {
      const a = nodes[i]
      const ax = a.x ?? 0
      const ay = a.y ?? 0
      const aFixed = isNodeFixed(a)
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j]
        if (adjacent.has(linkKey(a.id, b.id))) continue

        const bx = b.x ?? 0
        const by = b.y ?? 0
        const bFixed = isNodeFixed(b)

        const dx = bx - ax
        const dy = by - ay
        let distSq = dx * dx + dy * dy
        if (distSq < 1) distSq = 1

        const repel = (strength * alpha) / distSq
        const dist = Math.sqrt(distSq)
        const fx = (dx / dist) * repel
        const fy = (dy / dist) * repel

        if (!aFixed) {
          a.vx = (a.vx ?? 0) - fx
          a.vy = (a.vy ?? 0) - fy
        }
        if (!bFixed) {
          b.vx = (b.vx ?? 0) + fx
          b.vy = (b.vy ?? 0) + fy
        }
      }
    }
  }

  force.initialize = (n: GraphNode[]) => { nodes = n }
  return force
}

function zeroVelocities(nodes: GraphNode[]): void {
  for (const node of nodes) {
    node.vx = 0
    node.vy = 0
  }
}

/** Hold nodes at seeded positions during warmup so charge cannot spin the graph. */
function pinNodesAtSeed(nodes: GraphNode[]): void {
  for (const node of nodes) {
    if (node.type === 'root') {
      node.fx = 0
      node.fy = 0
    } else {
      node.fx = node.x
      node.fy = node.y
    }
  }
}

function unpinNodes(nodes: GraphNode[]): void {
  for (const node of nodes) {
    if (node.type === 'root') continue
    delete node.fx
    delete node.fy
  }
  zeroVelocities(nodes)
}

/** Pin every node at its current position so the layout stays still during navigation. */
function freezeAllNodes(nodes: GraphNode[]): void {
  pinNodesAtSeed(nodes)
  zeroVelocities(nodes)
}

function drawLabelLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
  fillStyle: string,
  shadowOffsets?: readonly (readonly [number, number])[],
) {
  const blockOffset = ((lines.length - 1) * lineHeight) / 2
  ctx.fillStyle = fillStyle
  for (let i = 0; i < lines.length; i++) {
    const ly = y - blockOffset + i * lineHeight
    if (shadowOffsets) {
      for (const [dx, dy] of shadowOffsets) ctx.fillText(lines[i], x + dx, ly + dy)
    } else {
      ctx.fillText(lines[i], x, ly)
    }
  }
}

// ── Component ──────────────────────────────────────────────────────────────

export default function Graph({ nodes, links }: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graphRef     = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const router       = useRouter()

  // Tracks current zoom so the wheel handler can accumulate it
  const zoomLevel    = useRef(GRAPH_DEFAULT_ZOOM)
  // Prevents the wheel handler from fighting the navigation zoom
  const isNavigating = useRef(false)

  const [dims, setDims]         = useState({ w: 800, h: 600 })
  const [ready, setReady]       = useState(false)
  const [overlay, setOverlay]   = useState<Overlay | null>(null)
  // Bump this counter whenever an image finishes loading so the canvas repaints
  const [imageTick, setImageTick] = useState(0)
  const triggerRepaint = useCallback(() => setImageTick(n => n + 1), [])
  const noopRepaint    = useCallback(() => {}, [])
  const forcesReady    = useRef(false)
  const layoutReleased = useRef(false)
  const engineTicks    = useRef(0)
  const alphaById      = useRef(new Map<string, number>())
  const enterPlayed    = useRef(false)
  const awaitingEnter  = useRef(
    typeof window !== 'undefined' && peekCenterTransitionEnter() === 'from-about',
  )
  const layoutSeeded   = useRef(false)

  const {
    registerGraphHandlers,
    setCategoryEmergenceItems,
    transitionToAbout,
    isTransitioning,
  } = useCenterTransition()

  const setupSimulationForces = useCallback((reheat: boolean) => {
    const fg = graphRef.current
    if (!fg) return false

    const adjacent = buildLinkAdjacency(links)
    const repulsionStrength = UNLINKED_REPEL_STRENGTH
    const treeLinks = resolveTreeLinks(links, nodes)

    fg.d3Force('center', null)
    fg.d3Force('charge', null)
    fg.d3Force('link', null)
    fg.d3Force('treeLink', forceTreeLinks(treeLinks))
    fg.d3Force(
      'collision',
      forceCollide<GraphNode>()
        .radius((n: GraphNode) => n.collisionR ?? 14)
        .strength(COLLISION_STRENGTH)
        .iterations(COLLISION_ITERS),
    )
    fg.d3Force('repel', forceSimpleRepel(adjacent, repulsionStrength))
    zeroVelocities(nodes)
    if (reheat) fg.d3ReheatSimulation()
    forcesReady.current = true
    return true
  }, [nodes, links])

  // Metrics, seeded layout, collision — once per graph data change
  useEffect(() => {
    assignNodeMetrics(nodes)

    if (!layoutSeeded.current) {
      seedInitialPositions(nodes, links)
      pinNodesAtSeed(nodes)
      layoutSeeded.current = true
      layoutReleased.current = false
      engineTicks.current = 0
    }

    zeroVelocities(nodes)
    forcesReady.current = false

    const shouldReheat = !awaitingEnter.current && !enterPlayed.current
    const id = requestAnimationFrame(() => setupSimulationForces(shouldReheat))
    return () => cancelAnimationFrame(id)
  }, [nodes, links, setupSimulationForces])

  useLayoutEffect(() => {
    if (!awaitingEnter.current) return
    for (const node of nodes) {
      if (node.type !== 'root') alphaById.current.set(node.id, 0)
    }
  }, [nodes])

  // Strict-mode recovery when the enter flag was consumed before animation finished.
  useEffect(() => {
    if (peekCenterTransitionEnter() === 'from-about') return
    if (!awaitingEnter.current) return

    awaitingEnter.current = false
    enterPlayed.current = true
    layoutReleased.current = true
    for (const node of nodes) {
      if (node.type !== 'root') alphaById.current.set(node.id, 1)
    }
    unpinNodes(nodes)
    triggerRepaint()
  }, [nodes, triggerRepaint])

  useEffect(() => {
    setCategoryEmergenceItems(
      nodes
        .filter(n => n.type === 'category')
        .map(n => ({
          id:    n.slug ?? n.id,
          kind:  'category' as const,
          label: n.name,
          color: categoryEmergenceColor(n.slug),
        })),
    )

    registerGraphHandlers({
      retract: () =>
        animateGraphNodesRetract(
          nodes,
          alphaById.current,
          noopRepaint,
        ),
    })

    return () => registerGraphHandlers(null)
  }, [nodes, registerGraphHandlers, setCategoryEmergenceItems])

  const playGraphEnter = useCallback(() => {
    if (enterPlayed.current) return
    enterPlayed.current = true
    layoutReleased.current = true
    awaitingEnter.current = false

    pinNodesAtSeed(nodes)
    for (const node of nodes) {
      if (node.type !== 'root') alphaById.current.set(node.id, 0)
    }
    triggerRepaint()

    const finishEnter = () => {
      unpinNodes(nodes)
      zeroVelocities(nodes)
      triggerRepaint()
    }

    const fadeTargets = nodes.filter(n => n.type !== 'root').map(n => ({ id: n.id, a: 0 }))
    if (fadeTargets.length === 0) {
      finishEnter()
      return
    }

    void import('animejs').then(({ animate }) => {
      animate(fadeTargets, {
        a:        1,
        duration: 480,
        ease:     'outCubic',
        onUpdate: () => {
          for (const t of fadeTargets) alphaById.current.set(t.id, t.a)
          triggerRepaint()
        },
        onComplete: finishEnter,
      })
    })
  }, [nodes, triggerRepaint])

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
    if (!graphRef.current || isNavigating.current || isTransitioning) return

    if (node.type === 'root') {
      isNavigating.current = true
      freezeAllNodes(nodes)
      transitionToAbout()
      return
    }

    isNavigating.current = true
    freezeAllNodes(nodes)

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
  }, [router, nodes, transitionToAbout, isTransitioning])
  
  // ── Cursor ───────────────────────────────────────────────────────────────
  const handleNodeHover = useCallback(() => {
    // No hover feedback
  }, [])

  const handleNodeDrag = useCallback(() => {
    graphRef.current?.d3ReheatSimulation()
  }, [])

  // ── Node drag end (only root stays pinned) ───────────────────────────────
  const handleNodeDragEnd = useCallback((node: GraphNode) => {
    if (node.type === 'root') {
      node.fx = 0
      node.fy = 0
    } else {
      delete node.fx
      delete node.fy
    }
    graphRef.current?.d3ReheatSimulation()
  }, [])

  const paintPointerArea = useCallback((
    node: GraphNode,
    color: string,
    ctx: CanvasRenderingContext2D,
    globalScale: number,
  ) => {
    const r = getDisplayRadius(ctx, node, globalScale)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(node.x ?? 0, node.y ?? 0, r, 0, 2 * Math.PI)
    ctx.fill()
  }, [])

  // ── Node painter ─────────────────────────────────────────────────────────
  const paintNode = useCallback((
    node: GraphNode,
    ctx: CanvasRenderingContext2D,
    globalScale: number,
  ) => {
    const x = node.x ?? 0
    const y = node.y ?? 0
    const alpha = getNodeAlpha(alphaById.current, node)

    ctx.save()
    ctx.globalAlpha = alpha

    if (node.type === 'root') {
      const radius = getDisplayRadius(ctx, node, globalScale)
      const imageUrl = getNodeImageUrl(node)
      const img = imageUrl ? getCachedImage(imageUrl, triggerRepaint) : null
      const labelLayout = layoutNodeLabel(ctx, node, globalScale)

      drawProfileCenterNode(ctx, x, y, radius, {
        img,
        label: img ? null : node.name,
        labelFontSize: labelLayout.fontSize,
        labelFontWeight: labelLayout.fontWeight,
      })
      ctx.restore()
      return
    }

    const color     = getNodeColor(node)
    const showLabel = node.type === 'category' || node.type === 'page'
    const labelLayout = showLabel
      ? layoutNodeLabel(ctx, node, globalScale)
      : null
    const radius = getDisplayRadius(ctx, node, globalScale)

    // ── Glow halo (always, even for image nodes) ──────────────────────
    if (node.type !== 'page') {
      const haloR = radius * 1.6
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
    ctx.lineWidth    = 1
    ctx.strokeStyle  = img ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.18)'
    ctx.stroke()

    // ── Label ─────────────────────────────────────────────────────────
    if (labelLayout) {
      const { fontSize, fontWeight, lines, lineHeight } = labelLayout
      const shadows = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] as const
      ctx.font         = `${fontWeight} ${fontSize}px "Inter", system-ui, sans-serif`
      ctx.textAlign    = 'center'
      ctx.textBaseline = 'middle'
      drawLabelLines(ctx, lines, x, y, lineHeight, 'rgba(13, 11, 30, 0.8)', shadows)
      drawLabelLines(ctx, lines, x, y, lineHeight, 'rgba(255,255,255,0.92)')
    }

    ctx.restore()
  }, [triggerRepaint])

  // ── Link color ───────────────────────────────────────────────────────────
  const paintLink = useCallback(
    (link: { source: GraphNode; target: GraphNode }) => {
      void imageTick
      const source = link.source as GraphNode
      const target = link.target as GraphNode
      const alpha = Math.min(
        getNodeAlpha(alphaById.current, source),
        getNodeAlpha(alphaById.current, target),
      )
      return withLinkAlpha(getLinkColor(source), alpha)
    },
    [imageTick],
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
        nodePointerAreaPaint={paintPointerArea}
        linkColor={paintLink}
        linkWidth={1.2}
        d3AlphaDecay={0.028}
        d3VelocityDecay={0.55}
        onNodeClick={handleNodeClick}
        onNodeHover={handleNodeHover}
        onNodeDrag={handleNodeDrag}
        onNodeDragEnd={handleNodeDragEnd}
        enableNodeDrag={true}
        enableZoomInteraction={false}
        enablePanInteraction={false}
        warmupTicks={WARMUP_TICKS}
        cooldownTicks={120}
        onEngineTick={() => {
          if (layoutReleased.current || enterPlayed.current || awaitingEnter.current) return
          engineTicks.current += 1
          if (engineTicks.current >= WARMUP_TICKS) {
            unpinNodes(nodes)
            layoutReleased.current = true
          }
        }}
        onEngineStop={() => {
          if (!forcesReady.current) setupSimulationForces(false)
          if (!layoutReleased.current && !enterPlayed.current && !awaitingEnter.current) {
            unpinNodes(nodes)
            layoutReleased.current = true
          }
          if (!ready && graphRef.current) {
            graphRef.current.centerAt(0, 0, 0)
            graphRef.current.zoom(zoomLevel.current, 0)
            setReady(true)
            if (peekCenterTransitionEnter() === 'from-about') {
              consumeCenterTransitionEnter()
              playGraphEnter()
            }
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
