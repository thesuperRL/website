import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'CRL', template: '%s · CRL' },
  description: "Ryan Li's knowledge graph",
}

export const viewport: Viewport = {
  themeColor: '#0d0b1e',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-void-950 text-slate-200 antialiased">{children}</body>
    </html>
  )
}
