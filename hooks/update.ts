// Is there a newer Agent Dimensions? Asked of GitHub at most once a day, by whichever session asks first; the answer is
// kept in the shared store for the rest. Nothing is sent but the request itself.

export const RELEASES = 'https://api.github.com/repos/Piped-Creations/agent-dimensions/releases/latest'
export const DAY_MS = 24 * 60 * 60 * 1000

/** What the last check found, kept in the store as `updateCheck`. */
export type Checked = { at: number; latest?: string; url?: string }

/** The version a release's tag names ("agent-dimensions--v1.2.0" is 1.2.0), and its page. */
export function latestOf(text: string): { latest: string; url?: string } | undefined {
  let json: { tag_name?: unknown; html_url?: unknown }
  try { json = JSON.parse(text) } catch { return undefined }
  const m = /v?(\d+\.\d+\.\d+)$/.exec(String(json?.tag_name ?? ''))
  if (!m?.[1]) return undefined
  const url = typeof json.html_url === 'string' && json.html_url.startsWith('https://github.com/') ? json.html_url : undefined
  return { latest: m[1], url }
}

/** Whether version `a` is newer than `b` (both as 1.2.3). */
export function newer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0
  }
  return false
}

/** Whether to ask GitHub again: never asked, or not for a day. */
export function due(last: Checked | undefined, now: number): boolean {
  return !last || !(last.at <= now) || now - last.at >= DAY_MS
}

/** The update to tell of, if the last check found a version newer than this one. */
export function updateOf(last: Checked | undefined, mine: string | undefined): { version: string; url: string } | undefined {
  if (!mine || !last?.latest || !newer(last.latest, mine)) return undefined
  return { version: last.latest, url: last.url ?? 'https://github.com/Piped-Creations/agent-dimensions/releases' }
}
