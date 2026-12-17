import { json } from '@sveltejs/kit'
import { createGuestNode } from '#lib/server/db.ts'
import { renderGuestMarkdown } from '#lib/server/markdown.ts'
import { checkRateLimit, clientIp } from '#lib/server/rateLimit.ts'
import type { RequestHandler } from './$types'

// Creates a guest node. Returns its id and a one-use edit token; the token is
// the only thing that lets anyone link the node afterwards.
export const POST: RequestHandler = async (event) => {
  let body: { name?: unknown; type?: unknown; text?: unknown; author?: unknown }
  try {
    body = await event.request.json()
  } catch {
    return json({ error: 'invalid JSON' }, { status: 400 })
  }
  if (!checkRateLimit(clientIp(event))) return json({ error: 'rate limited' }, { status: 429 })

  const name = typeof body.name === 'string' ? body.name.slice(0, 60).trim() : ''
  if (!name) return json({ error: 'name is required' }, { status: 400 })
  const type = body.type
  if (type !== 'category' && type !== 'page') return json({ error: 'invalid type' }, { status: 400 })
  const text =
    type === 'page' && typeof body.text === 'string' && body.text.trim()
      ? await renderGuestMarkdown(body.text.slice(0, 2000))
      : null
  const author = (typeof body.author === 'string' && body.author.slice(0, 40).trim()) || null

  const id = crypto.randomUUID()
  const editToken = crypto.randomUUID()
  await createGuestNode(id, name, type, text, author, editToken)
  return json({ id, editToken, text }, { status: 201 })
}
