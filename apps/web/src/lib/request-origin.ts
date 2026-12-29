import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'

/** A host name with an optional port, nothing else. */
const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i

/** The page's own origin from its `Host`: https everywhere but in dev. */
export function originOf(host: string | undefined): string {
  if (!host || !HOST.test(host)) return ''
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host)
  return `${local ? 'http' : 'https'}://${host}`
}

/** For what must be a whole address (a link's preview picture, #1693). */
export const requestOrigin = createIsomorphicFn()
  .client(() => window.location.origin)
  .server(() => originOf(getRequestHeader('host')))
