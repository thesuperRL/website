'use client'

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { usePathname, useRouter } from 'next/navigation'
import CenterTransitionOverlay, {
  type EmergenceItem,
  type OverlayPhase,
} from '@/components/CenterTransitionOverlay'
import { socialLinks } from '../../config/socialLinks'
import {
  EMERGE_DURATION_MS,
  markCenterTransitionEnter,
} from '../../config/centerTransition'

interface GraphHandlers {
  retract: () => Promise<void>
}

interface AboutHandlers {
  retract: () => Promise<void>
}

interface CenterTransitionContextValue {
  registerGraphHandlers: (handlers: GraphHandlers | null) => void
  registerAboutHandlers: (handlers: AboutHandlers | null) => void
  setCategoryEmergenceItems: (items: EmergenceItem[]) => void
  transitionToAbout: () => void
  transitionToGraph: () => void
  isTransitioning: boolean
}

const CenterTransitionContext = createContext<CenterTransitionContextValue | null>(null)

function wait(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms))
}

export function CenterTransitionProvider({ children }: { children: ReactNode }) {
  const router   = useRouter()
  const pathname = usePathname()
  const graphRef = useRef<GraphHandlers | null>(null)
  const aboutRef = useRef<AboutHandlers | null>(null)
  const categoryItemsRef = useRef<EmergenceItem[]>([])
  const busyRef  = useRef(false)

  const [phase, setPhase] = useState<OverlayPhase>('idle')
  const [emergenceItems, setEmergenceItems] = useState<EmergenceItem[]>([])
  const [isTransitioning, setIsTransitioning] = useState(false)

  const registerGraphHandlers = useCallback((handlers: GraphHandlers | null) => {
    graphRef.current = handlers
  }, [])

  const registerAboutHandlers = useCallback((handlers: AboutHandlers | null) => {
    aboutRef.current = handlers
  }, [])

  const setCategoryEmergenceItems = useCallback((items: EmergenceItem[]) => {
    categoryItemsRef.current = items
  }, [])

  const runTransition = useCallback(async (
    retract: () => Promise<void>,
    items: EmergenceItem[],
    href: '/about' | '/',
    enterMark: 'from-graph' | 'from-about',
    options?: { skipOverlayEmerge?: boolean },
  ) => {
    if (busyRef.current) return
    busyRef.current = true
    setIsTransitioning(true)
    setEmergenceItems(items)

    setPhase('retract')
    await retract()

    if (options?.skipOverlayEmerge) {
      await wait(24)
      markCenterTransitionEnter(enterMark)
      router.push(href)
      await wait(50)
      setPhase('idle')
      setEmergenceItems([])
      setIsTransitioning(false)
      busyRef.current = false
      return
    }

    await wait(40)

    setPhase('emerge')
    await wait(EMERGE_DURATION_MS + items.length * 55)

    markCenterTransitionEnter(enterMark)
    router.push(href)

    await wait(100)
    setPhase('idle')
    setEmergenceItems([])
    setIsTransitioning(false)
    busyRef.current = false
  }, [router])

  const transitionToAbout = useCallback(() => {
    if (pathname !== '/' || !graphRef.current || busyRef.current) return

    const items: EmergenceItem[] = socialLinks.map(link => ({
      id:    link.id,
      kind:  'social',
      label: link.label,
    }))

    void runTransition(
      () => graphRef.current!.retract(),
      items,
      '/about',
      'from-graph',
    )
  }, [pathname, runTransition])

  const transitionToGraph = useCallback(() => {
    if (pathname !== '/about' || !aboutRef.current || busyRef.current) return

    void runTransition(
      () => aboutRef.current!.retract(),
      categoryItemsRef.current,
      '/',
      'from-about',
      { skipOverlayEmerge: true },
    )
  }, [pathname, runTransition])

  return (
    <CenterTransitionContext.Provider
      value={{
        registerGraphHandlers,
        registerAboutHandlers,
        setCategoryEmergenceItems,
        transitionToAbout,
        transitionToGraph,
        isTransitioning,
      }}
    >
      {children}
      <CenterTransitionOverlay phase={phase} items={emergenceItems} />
    </CenterTransitionContext.Provider>
  )
}

export function useCenterTransition() {
  const ctx = useContext(CenterTransitionContext)
  if (!ctx) throw new Error('useCenterTransition must be used within CenterTransitionProvider')
  return ctx
}

export function useCenterTransitionOptional() {
  return useContext(CenterTransitionContext)
}
