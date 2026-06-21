import { PROFILE_NODE_STROKE_PX, profileNodeStyle } from '../../config/profileNode'

function drawClippedImage(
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

  const d = radius * 2
  const scale = Math.max(d / img.naturalWidth, d / img.naturalHeight)
  const dw = img.naturalWidth * scale
  const dh = img.naturalHeight * scale
  ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh)
  ctx.restore()
}

export interface DrawProfileCenterNodeOptions {
  img?:           HTMLImageElement | null
  label?:         string | null
  labelFontSize?: number
  labelFontWeight?: number
}

/** Draw the Ryan Li center node — shared look for graph canvas and /about. */
export function drawProfileCenterNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  opts: DrawProfileCenterNodeOptions = {},
) {
  const { img, label, labelFontSize = 14, labelFontWeight = 600 } = opts
  const { gradientStart, gradientEnd, borderColor, glowColor } = profileNodeStyle

  // Outer glow
  const haloR = radius * 1.5
  const glow = ctx.createRadialGradient(x, y, radius * 0.25, x, y, haloR)
  glow.addColorStop(0, glowColor)
  glow.addColorStop(1, 'transparent')
  ctx.beginPath()
  ctx.arc(x, y, haloR, 0, 2 * Math.PI)
  ctx.fillStyle = glow
  ctx.fill()

  // Fill: photo or gradient
  if (img) {
    drawClippedImage(ctx, img, x, y, radius)
  } else {
    const fill = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius)
    fill.addColorStop(0, gradientStart)
    fill.addColorStop(1, gradientEnd)
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, 2 * Math.PI)
    ctx.fillStyle = fill
    ctx.fill()
  }

  // Border ring
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 2 * Math.PI)
  ctx.lineWidth = PROFILE_NODE_STROKE_PX
  ctx.strokeStyle = borderColor
  ctx.stroke()

  // Label when no photo
  if (!img && label) {
    const shadows = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] as const
    ctx.font = `${labelFontWeight} ${labelFontSize}px "Inter", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const [ox, oy] of shadows) {
      ctx.fillStyle = 'rgba(13, 11, 30, 0.8)'
      ctx.fillText(label, x + ox, y + oy)
    }
    ctx.fillStyle = profileNodeStyle.labelColor
    ctx.fillText(label, x, y)
  }
}
