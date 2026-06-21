import fs from 'fs'
import path from 'path'
import { NextResponse } from 'next/server'

const VAULT_PATH = path.join(process.cwd(), 'website-slash-blog')

const MIME_TYPES: Record<string, string> = {
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.webp': 'image/webp',
  '.svg':  'image/svg+xml',
  '.bmp':  'image/bmp',
  '.pdf':  'application/pdf',
}

interface Props {
  params: Promise<{ path: string[] }>
}

export async function GET(_request: Request, { params }: Props) {
  const { path: segments } = await params
  const relativePath = segments.map(decodeURIComponent).join('/')
  const filePath = path.normalize(path.join(VAULT_PATH, relativePath))
  const vaultRoot = path.normalize(VAULT_PATH + path.sep)

  if (filePath !== path.normalize(VAULT_PATH) && !filePath.startsWith(vaultRoot)) {
    return new NextResponse('Not found', { status: 404 })
  }

  const ext = path.extname(filePath).toLowerCase()
  const contentType = MIME_TYPES[ext]
  if (!contentType) {
    return new NextResponse('Not found', { status: 404 })
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return new NextResponse('Not found', { status: 404 })
  }

  const body = fs.readFileSync(filePath)
  return new NextResponse(body, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
