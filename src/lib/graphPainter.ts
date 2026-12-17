import type { GraphNode } from '#lib/types.ts'

// Canvas painting shared by Graph.svelte (/graph) and GuestGraph.svelte
// (/make-my-graph), so vault nodes look identical on both.

export const BG = '#0d0b1e'

export const NODE_COLOR: Record<GraphNode['type'], string> = {
  root: '#ffffff',
  category: '#7c4dff',
  page: '#94a3b8'
}

export const LABEL_COLOR: Record<GraphNode['type'], string> = {
  root: '#0d0b1e',
  category: '#e2e8f0',
  page: '#94a3b8'
}

// CrlNode on /about is a 64px (w-16) disc lettered at 14px (text-sm). The
// graph's CRL is painted at those screen sizes at every zoom by dividing by
// the canvas scale, so it looks identical on both pages. nodeR('root') only
// sizes its collision radius now.
export const ROOT_SCREEN_R = 32
const ROOT_SCREEN_FONT = 14

export function nodeR(type: GraphNode['type']): number {
  if (type === 'root') return 23
  if (type === 'category') return 16
  return 7
}

// Font the painter uses for node labels, at scale 1.
const LABEL_FONT = '10px Inter, sans-serif'

// Labels are truncated, so the drawn string is what collision has to reason
// about, not the full title.
export function labelFor(n: GraphNode): string {
  return n.name.length > 22 ? n.name.slice(0, 20) + '\u2026' : n.name
}

// Half the drawn width of a label, in world units at scale 1. Measured once
// per distinct string on a throwaway 2D context; the canvas is created
// lazily because this module is also evaluated during SSR.
let measureCtx: CanvasRenderingContext2D | null = null
const labelHalfWidths = new Map<string, number>()
export function labelHalfWidth(label: string): number {
  const cached = labelHalfWidths.get(label)
  if (cached !== undefined) return cached
  measureCtx ??= document.createElement('canvas').getContext('2d')
  if (!measureCtx) return 0
  measureCtx.font = LABEL_FONT
  const half = measureCtx.measureText(label).width / 2
  labelHalfWidths.set(label, half)
  return half
}

// Collision radius. A plain circle around the dot is not enough: the label
// is drawn centred underneath, so what actually collides is a box roughly
// one label wide. Sizing the circle to the label's half-width separates
// neighbours horizontally, which is the direction labels overlap in, and
// costs far less spread than raising the radius for every node uniformly.
// The root draws its label inside the circle, so it only needs the dot.
export const collideR = (n: GraphNode) =>
  n.type === 'root' ? nodeR('root') + 8 : Math.max(nodeR(n.type) + 8, labelHalfWidth(labelFor(n)) + 4)

// -------------------------------------------------------------------------
// Node images
// -------------------------------------------------------------------------

// One decoded image per distinct URL, shared by every node that uses it.
// Filled from onMount (browser only); URLs are already resolved server-side.
export const images = new Map<string, HTMLImageElement>()

// Paint the image for `url` into the circle (x, y, r), centre-cropped to a
// square so it covers the circle like CSS `object-fit: cover`. Returns false
// while the image is still loading or failed to decode, so the caller can
// fall back to the flat fill.
function paintImage(ctx: CanvasRenderingContext2D, url: string, x: number, y: number, r: number): boolean {
  const img = images.get(url)
  if (!img || !img.complete || img.naturalWidth === 0) return false
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  const sx = (img.naturalWidth - side) / 2
  const sy = (img.naturalHeight - side) / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.clip()
  ctx.drawImage(img, sx, sy, side, side, x - r, y - r, 2 * r, 2 * r)
  ctx.restore()
  return true
}

// Thin ring in the node's own colour around an image, so an image-filled
// node still reads as a category, page, or root at a glance.
function paintRing(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, scale: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5 / scale
  ctx.stroke()
}

// -------------------------------------------------------------------------
// Canvas node painter
// -------------------------------------------------------------------------

// `color` overrides the type's fill, for nodes that are not from the vault.
export function paintNode(n: GraphNode, ctx: CanvasRenderingContext2D, scale: number, color?: string) {
  const x = n.x ?? 0
  const y = n.y ?? 0
  if (!isFinite(x) || !isFinite(y)) return
  if (n.type === 'root') {
    const r = ROOT_SCREEN_R / scale
    // Glow
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5)
    grd.addColorStop(0, 'rgba(124,77,255,0.35)')
    grd.addColorStop(1, 'rgba(124,77,255,0)')
    ctx.beginPath()
    ctx.arc(x, y, r * 2.5, 0, 2 * Math.PI)
    ctx.fillStyle = grd
    ctx.fill()
    // An image replaces the white disc and its CRL lettering.
    if (n.image && paintImage(ctx, n.image, x, y, r)) {
      paintRing(ctx, NODE_COLOR.root, x, y, r, scale)
      return
    }
    // Circle
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fillStyle = NODE_COLOR.root
    ctx.fill()
    // Label
    ctx.font = `bold ${ROOT_SCREEN_FONT / scale}px Inter, sans-serif`
    ctx.fillStyle = LABEL_COLOR.root
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CRL', x, y)
    return
  }
  const r = nodeR(n.type)

  // Main circle: the image if there is one and it has loaded, else flat.
  if (n.image && paintImage(ctx, n.image, x, y, r)) {
    paintRing(ctx, NODE_COLOR[n.type], x, y, r, scale)
  } else {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fillStyle = color ?? NODE_COLOR[n.type]
    ctx.fill()
  }

  // Label
  const fontSize = Math.max(3, 10 / scale)
  ctx.font = `${fontSize}px Inter, sans-serif`
  ctx.textAlign = 'center'
  const label = labelFor(n)
  ctx.fillStyle = LABEL_COLOR[n.type]
  ctx.textBaseline = 'top'
  ctx.fillText(label, x, y + r + 2)
}

// Slightly enlarged hit area so small nodes are easy to click.
export function paintHitArea(n: GraphNode, color: string, ctx: CanvasRenderingContext2D, scale: number) {
  const x = n.x ?? 0
  const y = n.y ?? 0
  if (!isFinite(x) || !isFinite(y)) return
  ctx.beginPath()
  ctx.arc(x, y, n.type === 'root' ? ROOT_SCREEN_R / scale : nodeR(n.type) + 6, 0, 2 * Math.PI)
  ctx.fillStyle = color
  ctx.fill()
}
