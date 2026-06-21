'use client'

import { CenterTransitionProvider } from '@/context/CenterTransitionContext'

export default function Providers({ children }: { children: React.ReactNode }) {
  return <CenterTransitionProvider>{children}</CenterTransitionProvider>
}
