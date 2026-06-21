export const CENTER_TRANSITION_STORAGE_KEY = 'center-transition-enter'

export type CenterTransitionEnter = 'from-graph' | 'from-about'

export const RETRACT_DURATION_MS = 520
export const EMERGE_DURATION_MS   = 620
export const LINE_SPACING_PX      = 92

export function markCenterTransitionEnter(value: CenterTransitionEnter) {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.setItem(CENTER_TRANSITION_STORAGE_KEY, value)
}

export function consumeCenterTransitionEnter(): CenterTransitionEnter | null {
  if (typeof sessionStorage === 'undefined') return null
  const value = sessionStorage.getItem(CENTER_TRANSITION_STORAGE_KEY)
  sessionStorage.removeItem(CENTER_TRANSITION_STORAGE_KEY)
  if (value === 'from-graph' || value === 'from-about') return value
  return null
}

/** Read pending enter mode without clearing sessionStorage. */
export function peekCenterTransitionEnter(): CenterTransitionEnter | null {
  if (typeof sessionStorage === 'undefined') return null
  const value = sessionStorage.getItem(CENTER_TRANSITION_STORAGE_KEY)
  if (value === 'from-graph' || value === 'from-about') return value
  return null
}

/** Evenly spaced horizontal line centered on origin. */
export function lineOffsets(count: number, spacing = LINE_SPACING_PX): number[] {
  if (count <= 0) return []
  if (count === 1) return [0]
  const half = (count - 1) / 2
  return Array.from({ length: count }, (_, i) => (i - half) * spacing)
}
