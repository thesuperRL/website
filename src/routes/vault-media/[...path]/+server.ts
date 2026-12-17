import fs from 'fs'
import path from 'path'
import type { RequestHandler } from './$types'

const VAULT_PATH = path.join(process.cwd(), 'website-slash-blog')

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
}

export const GET: RequestHandler = ({ params }) => {
  // SvelteKit hands rest parameters already URL-decoded.
  const filePath = path.normalize(path.join(VAULT_PATH, params.path))
  const vaultRoot = path.normalize(VAULT_PATH + path.sep)

  if (!filePath.startsWith(vaultRoot)) {
    return new Response('Not found', { status: 404 })
  }

  const ext = path.extname(filePath).toLowerCase()
  const contentType = MIME[ext]
  if (!contentType) return new Response('Not found', { status: 404 })

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return new Response('Not found', { status: 404 })
  }

  const buf = fs.readFileSync(filePath)
  return new Response(buf, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
