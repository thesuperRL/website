'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { animate } from 'animejs'
import { socialLinks } from '../../config/socialLinks'
import {
  consumeCenterTransitionEnter,
  peekCenterTransitionEnter,
  RETRACT_DURATION_MS,
} from '../../config/centerTransition'
import { useCenterTransition } from '@/context/CenterTransitionContext'
import ProfileCenterNode from '@/components/ProfileCenterNode'
import { SocialIcon } from '@/components/SocialIcons'

const SIZE = 380
const ORBIT_RADIUS = 132
const ICON_SIZE = 72
const ORBIT_DURATION = 32

interface Props {
  hasProfilePhoto: boolean
}

function orbitTransform(angleDeg: number, radius: number) {
  return `rotate(${angleDeg}deg) translateX(${radius}px) rotate(${-angleDeg}deg)`
}

function getInitialOrbitRadius(): number {
  if (typeof window === 'undefined') return ORBIT_RADIUS
  return peekCenterTransitionEnter() === 'from-graph' ? 0 : ORBIT_RADIUS
}

export default function HomeOrbit({ hasProfilePhoto }: Props) {
  const [paused, setPaused] = useState(false)
  const [orbitRadius, setOrbitRadius] = useState(getInitialOrbitRadius)
  const orbitRadiusRef = useRef(ORBIT_RADIUS)
  orbitRadiusRef.current = orbitRadius

  const { registerAboutHandlers, transitionToGraph, isTransitioning } = useCenterTransition()

  const retractOrbit = useCallback(async () => {
    setPaused(true)
    const state = { radius: orbitRadiusRef.current }

    return new Promise<void>(resolve => {
      animate(state, {
        radius:   0,
        duration: RETRACT_DURATION_MS,
        ease:     'inCubic',
        onUpdate: () => setOrbitRadius(state.radius),
        onComplete: () => resolve(),
      })
    })
  }, [])

  useEffect(() => {
    registerAboutHandlers({ retract: retractOrbit })
    return () => registerAboutHandlers(null)
  }, [registerAboutHandlers, retractOrbit])

  useEffect(() => {
    const pending = peekCenterTransitionEnter()

    // Strict mode re-runs this effect after the flag was already consumed — restore full orbit.
    if (pending !== 'from-graph') {
      setOrbitRadius(r => (r < ORBIT_RADIUS * 0.95 ? ORBIT_RADIUS : r))
      return
    }

    consumeCenterTransitionEnter()
    const state = { radius: 0 }
    setOrbitRadius(0)

    const anim = animate(state, {
      radius:   ORBIT_RADIUS,
      duration: 480,
      ease:     'outCubic',
      onUpdate: () => setOrbitRadius(state.radius),
      onComplete: () => setOrbitRadius(ORBIT_RADIUS),
    })

    return () => { anim.pause() }
  }, [])

  return (
    <div
      className="relative mx-auto overflow-visible"
      style={{ width: SIZE, height: SIZE }}
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 rounded-full border border-violet-400/20"
        style={{
          width: ORBIT_RADIUS * 2,
          height: ORBIT_RADIUS * 2,
          transform: 'translate(-50%, -50%)',
          boxShadow: '0 0 60px rgba(124, 58, 237, 0.12)',
          opacity: orbitRadius / ORBIT_RADIUS,
        }}
      />

      {/* Full-size spin layer — pivot is box center, same as profile node */}
      <div
        className="orbit-spin absolute inset-0 z-10 overflow-visible"
        style={{
          animationDuration: `${ORBIT_DURATION}s`,
          animationPlayState: paused || isTransitioning ? 'paused' : 'running',
        }}
      >
        {socialLinks.map((link, index) => {
          const angle = (360 / socialLinks.length) * index
          const isExternal = link.href.startsWith('http')

          return (
            <div
              key={link.id}
              className="absolute left-1/2 top-1/2"
              style={{
                width: ICON_SIZE,
                height: ICON_SIZE,
                marginLeft: -ICON_SIZE / 2,
                marginTop: -ICON_SIZE / 2,
                transform: orbitTransform(angle, orbitRadius),
                opacity: Math.min(1, orbitRadius / 24),
                pointerEvents: orbitRadius < 8 ? 'none' : 'auto',
              }}
            >
              <div
                className="orbit-counter-spin h-full w-full"
                style={{
                  animationDuration: `${ORBIT_DURATION}s`,
                  animationPlayState: paused || isTransitioning ? 'paused' : 'running',
                }}
              >
                <a
                  href={link.href}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer' : undefined}
                  aria-label={link.label}
                  title={link.label}
                  onMouseEnter={() => setPaused(true)}
                  onMouseLeave={() => setPaused(false)}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  className="flex h-full w-full items-center justify-center rounded-full border border-violet-300/30 bg-[#1a1530] text-slate-100 shadow-[0_0_20px_rgba(124,58,237,0.25)] transition-transform hover:scale-110 hover:border-violet-300/60 hover:shadow-[0_0_28px_rgba(124,58,237,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
                >
                  <SocialIcon id={link.id} className="h-8 w-8" />
                </a>
              </div>
            </div>
          )
        })}
      </div>

      <div className="absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
        <ProfileCenterNode
          hasProfilePhoto={hasProfilePhoto}
          ariaLabel="Open content graph"
          title="Explore graph"
          onCenterClick={transitionToGraph}
        />
      </div>

      <p className="pointer-events-none absolute -bottom-12 left-1/2 w-max -translate-x-1/2 text-xs tracking-widest text-slate-500 uppercase">
        Click photo to explore
      </p>
    </div>
  )
}
