import { getGuestGraph } from '#lib/server/db.ts'
import { buildGraphData, getCategories } from '#lib/server/vault.ts'

// Vault graph plus every guest node and edge, both read per request.
export const load = async () => ({
  vault: buildGraphData(getCategories()),
  guest: await getGuestGraph()
})
