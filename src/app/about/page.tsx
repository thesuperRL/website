import type { Metadata } from 'next'
import Orbit from '@/components/Orbit'

export const metadata: Metadata = { title: 'About' }

export default function About() {
  return (
    <main className="w-screen h-screen overflow-hidden flex items-center justify-center">
      <Orbit />
    </main>
  )
}
