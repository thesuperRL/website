import fs from 'fs'
import path from 'path'
import HomeOrbit from '@/components/HomeOrbit'
import { profilePhoto } from '../../../config/socialLinks'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'About' }

export default function AboutPage() {
  const photoPath = path.join(process.cwd(), 'public', profilePhoto.replace(/^\//, ''))
  const hasProfilePhoto = fs.existsSync(photoPath)

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-[#0d0b1e] px-4">
      <span className="pointer-events-none absolute top-5 left-6 select-none text-sm font-semibold tracking-wider text-white/25">
        Ryan Li
      </span>

      <HomeOrbit hasProfilePhoto={hasProfilePhoto} />
    </main>
  )
}
