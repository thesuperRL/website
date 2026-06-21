import { animate } from 'animejs'
import type { GraphNode } from '@/lib/vault'
import { EMERGE_DURATION_MS, lineOffsets, RETRACT_DURATION_MS } from '../../config/centerTransition'

interface RetractEntry {
  node:   GraphNode
  startX: number
  startY: number
  t:      number
}

export function animateGraphNodesRetract(
  nodes: GraphNode[],
  alphaById: Map<string, number>,
  onFrame: () => void,
): Promise<void> {
  const targets: RetractEntry[] = nodes
    .filter(n => n.type !== 'root')
    .map(node => ({
      node,
      startX: node.x ?? 0,
      startY: node.y ?? 0,
      t:      0,
    }))

  if (targets.length === 0) return Promise.resolve()

  for (const entry of targets) {
    entry.node.fx = entry.startX
    entry.node.fy = entry.startY
  }

  return new Promise(resolve => {
    animate(targets, {
      t:        1,
      duration: RETRACT_DURATION_MS,
      ease:     'inCubic',
      onUpdate: () => {
        for (const entry of targets) {
          const p = entry.t
          const x = entry.startX * (1 - p)
          const y = entry.startY * (1 - p)
          entry.node.x  = x
          entry.node.y  = y
          entry.node.fx = x
          entry.node.fy = y
          alphaById.set(entry.node.id, Math.max(0, 1 - p))
        }
        onFrame()
      },
      onComplete: () => {
        for (const entry of targets) {
          alphaById.set(entry.node.id, 0)
        }
        onFrame()
        resolve()
      },
    })
  })
}

interface EnterEntry {
  node: GraphNode
  targetX: number
  targetY: number
  startX: number
  startY: number
  t: number
}

/** Animate category nodes from a horizontal line into their layout positions. */
export function animateGraphCategoriesEnter(
  nodes: GraphNode[],
  alphaById: Map<string, number>,
  onFrame: () => void,
  releasePins = true,
): Promise<void> {
  const categories = nodes.filter(n => n.type === 'category')
  if (categories.length === 0) return Promise.resolve()

  const offsets = lineOffsets(categories.length)
  const targets: EnterEntry[] = categories.map((node, index) => ({
    node,
    targetX: node.x ?? 0,
    targetY: node.y ?? 0,
    startX:  offsets[index],
    startY:  0,
    t:       0,
  }))

  for (const entry of targets) {
    entry.node.x  = entry.startX
    entry.node.y  = entry.startY
    entry.node.fx = entry.startX
    entry.node.fy = entry.startY
    alphaById.set(entry.node.id, 0)
  }
  onFrame()

  return new Promise(resolve => {
    animate(targets, {
      t:        1,
      duration: EMERGE_DURATION_MS,
      ease:     'outCubic',
      onUpdate: () => {
        for (const entry of targets) {
          const p = entry.t
          const x = entry.startX + (entry.targetX - entry.startX) * p
          const y = entry.startY + (entry.targetY - entry.startY) * p
          entry.node.x  = x
          entry.node.y  = y
          entry.node.fx = x
          entry.node.fy = y
          alphaById.set(entry.node.id, p)
        }
        onFrame()
      },
      onComplete: () => {
        for (const entry of targets) {
          entry.node.x  = entry.targetX
          entry.node.y  = entry.targetY
          if (releasePins) {
            delete entry.node.fx
            delete entry.node.fy
          } else {
            entry.node.fx = entry.targetX
            entry.node.fy = entry.targetY
          }
          alphaById.set(entry.node.id, 1)
        }
        onFrame()
        resolve()
      },
    })
  })
}

export function getNodeAlpha(alphaById: Map<string, number>, node: GraphNode): number {
  if (node.type === 'root') return 1
  return alphaById.get(node.id) ?? 1
}
