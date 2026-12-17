// In-process sliding window, shared by node and link submissions. Resets on
// redeploy, which is fine for a guestbook.
// ponytail: per-container; if Railway ever runs more than one instance, move
// the counter into a Postgres table.
const windows = new Map<string, number[]>()
const WINDOW_MS = 60 * 60 * 1000 // 1 hour
const MAX_WITHIN = 10 // submissions per window per IP

export function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const hits = (windows.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  if (hits.length >= MAX_WITHIN) {
    windows.set(ip, hits)
    return false
  }
  hits.push(now)
  windows.set(ip, hits)
  return true
}

// Railway's edge overwrites X-Real-IP on every public request, so it cannot
// be spoofed from outside; getClientAddress covers local dev.
export function clientIp(event: { request: Request; getClientAddress(): string }): string {
  return event.request.headers.get('x-real-ip') ?? event.getClientAddress()
}
