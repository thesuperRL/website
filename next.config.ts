import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  // Pin workspace root so Next.js doesn't pick up a parent lockfile
  outputFileTracingRoot: path.join(__dirname),
  // Allow reading vault files from outside src/
  serverExternalPackages: ['gray-matter'],
}

export default nextConfig
