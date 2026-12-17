import { buildGraphData, getCategories } from '#lib/server/vault.ts'

// No prerender / no ssr opt-outs: the vault is re-read on every request,
// matching the old `export const dynamic = 'force-dynamic'`.
export const load = () => buildGraphData(getCategories())
