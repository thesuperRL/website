import type { Metadata, Viewport } from 'next'
import './globals.css'
import Providers from '@/components/Providers'

export const metadata: Metadata = {
  title: {
    default: 'Ryan Li',
    template: '%s · Ryan Li',
  },
  description: "Ryan Li's personal website — writing, projects, and ideas.",
}

export const viewport: Viewport = {
  themeColor: '#0d0b1e',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
