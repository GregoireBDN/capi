/** The manifest's `protocol_handlers` scheme. */
const HANDOFF_SCHEME = 'web+capi'

/**
 * The page a hand-over asks for (#539; nothing in Capi starts one since
 * #1779, a website installed before still may). The installed app's protocol handler
 * (`web+capi`, manifest) opens `/open?to=<the web+capi: address>`; only a path
 * of this origin is kept, anything else goes to the dashboard (never an open
 * redirect).
 */
export function handoffTarget(to: unknown, fallback = '/dashboard'): string {
  if (typeof to !== 'string') return fallback
  const prefix = `${HANDOFF_SCHEME}:`
  if (!to.toLowerCase().startsWith(prefix)) return fallback
  let path = to.slice(prefix.length)
  // Some browsers add `//` after the scheme.
  if (path.startsWith('//')) path = path.slice(1)
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    return fallback
  }
  // Never back to `/open` itself.
  if (path === '/open' || path.startsWith('/open?')) return fallback
  return path
}
