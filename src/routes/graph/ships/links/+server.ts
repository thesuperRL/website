import { json } from '@sveltejs/kit'
import { createGuestLink } from '#lib/server/db.ts'
import { checkRateLimit, clientIp } from '#lib/server/rateLimit.ts'
import { buildGraphData, getCategories } from '#lib/server/vault.ts'
import type { RequestHandler } from './$types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// Links a guest node under a vault category or note, or a guest category
// under CRL.
// Only the creator, holding the node's edit token, can; nobody can rewire
// anyone else's node.
export const POST: RequestHandler = async (event) => {
  let body: { source?: unknown; target?: unknown; editToken?: unknown }
  try {
    body = await event.request.json()
  } catch {
    return json({ error: 'invalid JSON' }, { status: 400 })
  }
  const { source, target, editToken } = body
  if (typeof source !== 'string' || typeof target !== 'string' || typeof editToken !== 'string') {
    return json({ error: 'source, target and editToken are required' }, { status: 400 })
  }
  if (!checkRateLimit(clientIp(event))) return json({ error: 'rate limited' }, { status: 429 })
  if (!UUID.test(source)) return json({ error: 'invalid source' }, { status: 400 })
  // Only vault nodes (or CRL) on the graph right now, so no junk targets get stored.
  const isParent = buildGraphData(getCategories()).nodes.some(
    (n) => n.id === target && (n.type === 'category' || n.type === 'page' || n.type === 'root')
  )
  if (!isParent) return json({ error: 'target must be a vault category, note or CRL' }, { status: 400 })

  if (!(await createGuestLink(source, target, editToken))) return json({ error: 'forbidden' }, { status: 403 })
  return new Response(null, { status: 201 })
}
