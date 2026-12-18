import { json } from '@sveltejs/kit'
import { createGuestNode, deleteGuestNode, getGuestGraph } from '#lib/server/db.ts'
import { renderGuestMarkdown } from '#lib/server/markdown.ts'
import { checkRateLimit, clientIp } from '#lib/server/rateLimit.ts'
import type { RequestHandler } from './$types'

// Visitor spaceships on /graph. Fetched only when the "Show spaceships"
// toggle turns on, so the graph page itself never touches Postgres and keeps
// working when the database is down or DATABASE_URL is unset.
export const GET: RequestHandler = async () => {
  try {
    return json(await getGuestGraph())
  } catch {
    return json({ error: 'ships unavailable' }, { status: 503 })
  }
}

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// Destroys a node its creator left unattached. The edit token gates it like
// linking does; a mismatch is 403 whether or not the id exists, so the
// endpoint cannot be used to probe ids.
export const DELETE: RequestHandler = async (event) => {
  let body: { id?: unknown; editToken?: unknown }
  try {
    body = await event.request.json()
  } catch {
    return json({ error: 'invalid JSON' }, { status: 400 })
  }
  const { id, editToken } = body
  if (typeof id !== 'string' || typeof editToken !== 'string') {
    return json({ error: 'id and editToken are required' }, { status: 400 })
  }
  if (!checkRateLimit(clientIp(event))) return json({ error: 'rate limited' }, { status: 429 })
  if (!UUID.test(id)) return json({ error: 'invalid id' }, { status: 400 })
  if (!(await deleteGuestNode(id, editToken))) return json({ error: 'forbidden' }, { status: 403 })
  return new Response(null, { status: 204 })
}
