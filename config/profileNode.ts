import { profilePhoto } from './socialLinks'

/** Screen diameter of the Ryan Li node at default graph zoom and on /about. */
export const PROFILE_NODE_DIAMETER_PX = 128

/** Must match the initial zoomLevel ref in Graph.tsx. */
export const GRAPH_DEFAULT_ZOOM = 2.5

/** Graph-coordinate radius → PROFILE_NODE_DIAMETER_PX at GRAPH_DEFAULT_ZOOM. */
export const PROFILE_NODE_GRAPH_RADIUS =
  PROFILE_NODE_DIAMETER_PX / (2 * GRAPH_DEFAULT_ZOOM)

/** Root / profile center node stroke width (px). */
export const PROFILE_NODE_STROKE_PX = 2.5

/** Shared profile image used on /about and the graph root node. */
export { profilePhoto }

/** Center-node visual tokens — keep graph canvas and /about DOM in sync. */
export const profileNodeStyle = {
  gradientStart: '#6d28d9',
  gradientEnd:   '#0d0b1e',
  borderColor:   'rgba(196, 181, 253, 0.4)',
  glowColor:     'rgba(124, 58, 237, 0.35)',
  glowBlurPx:    48,
  labelColor:    '#ffffff',
  fallbackTextColor: '#ffffff',
} as const

/** CSS properties for the profile center node (about page). */
export const profileNodeCss = {
  width:        PROFILE_NODE_DIAMETER_PX,
  height:       PROFILE_NODE_DIAMETER_PX,
  borderWidth:  PROFILE_NODE_STROKE_PX,
  borderStyle:  'solid' as const,
  borderColor:  profileNodeStyle.borderColor,
  borderRadius: '50%',
  background:   `linear-gradient(to bottom right, ${profileNodeStyle.gradientStart}, ${profileNodeStyle.gradientEnd})`,
  boxShadow:    `0 0 ${profileNodeStyle.glowBlurPx}px ${profileNodeStyle.glowColor}`,
}
