'use client'

import { useEffect, useRef } from 'react'
import { animate, createTimeline } from 'animejs'
import { SocialIcon } from '@/components/SocialIcons'
import { categoryConfig, defaultConfig } from '../../config/categories'
import {
  EMERGE_DURATION_MS,
  lineOffsets,
  RETRACT_DURATION_MS,
} from '../../config/centerTransition'

export type OverlayPhase = 'idle' | 'retract' | 'emerge'

export interface EmergenceItem {
  id:    string
  kind:  'social' | 'category'
  label: string
  color?: string
}

interface Props {
  phase: OverlayPhase
  items: EmergenceItem[]
}

export default function CenterTransitionOverlay({ phase, items }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const itemRefs     = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    if (phase !== 'emerge' || items.length === 0) return

    const nodes = itemRefs.current.filter(Boolean) as HTMLDivElement[]
    if (nodes.length === 0) return

    const offsets = lineOffsets(nodes.length)

    nodes.forEach(node => {
      node.style.opacity = '0'
      node.style.transform = 'translate(-50%, -50%) scale(0.35)'
    })

    const tl = createTimeline()
    nodes.forEach((node, index) => {
      tl.add(node, {
        translateX: offsets[index],
        translateY: 0,
        opacity:    1,
        scale:      1,
        duration:   EMERGE_DURATION_MS,
        ease:       'outCubic',
      }, index * 55)
    })

    return () => {
      tl.pause()
    }
  }, [phase, items])

  if (phase === 'idle') return null

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-[100]"
      aria-hidden={false}
    >
      {phase === 'emerge' && items.map((item, index) => (
        <div
          key={item.id}
          ref={el => { itemRefs.current[index] = el }}
          className="absolute left-1/2 top-1/2 flex items-center justify-center rounded-full border text-sm font-medium shadow-lg"
          style={{
            width:        56,
            height:       56,
            marginLeft:   -28,
            marginTop:    -28,
            borderColor:  'rgba(196, 181, 253, 0.35)',
            background:   item.kind === 'category'
              ? (item.color ?? defaultConfig.nodeColor) + 'cc'
              : '#1a1530',
            color:        '#f8fafc',
            boxShadow:    item.kind === 'category'
              ? `0 0 24px ${(item.color ?? defaultConfig.nodeColor)}55`
              : '0 0 20px rgba(124, 58, 237, 0.3)',
            opacity:      0,
            transform:    'translate(-50%, -50%) scale(0.35)',
          }}
        >
          {item.kind === 'social' ? (
            <SocialIcon id={item.id} className="h-6 w-6" />
          ) : (
            <span className="px-1 text-center text-[10px] leading-tight">{item.label}</span>
          )}
        </div>
      ))}

      {phase === 'retract' && (
        <div
          className="absolute left-1/2 top-1/2 h-40 w-40 rounded-full"
          style={{
            marginLeft: -80,
            marginTop:  -80,
            background: 'radial-gradient(circle, rgba(124,58,237,0.18) 0%, transparent 70%)',
            animation:  `center-retract-pulse ${RETRACT_DURATION_MS}ms ease-in-out`,
          }}
        />
      )}
    </div>
  )
}

/** Resolve category color for emergence chips. */
export function categoryEmergenceColor(slug: string | undefined): string {
  if (!slug) return defaultConfig.nodeColor
  return categoryConfig[slug]?.nodeColor ?? defaultConfig.nodeColor
}
