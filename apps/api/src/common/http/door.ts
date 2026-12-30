import type { IncomingHttpHeaders } from 'node:http'
import { type Edge, readEdge } from './edge'

/**
 * Which of Capi's two sites sent the request (#1764): the admin's own site
 * (#1682) or Capi, the phone app included.
 *
 * The admin site's server names itself in `X-Capi-Site` on everything it
 * sends (its `/api` proxy and its server-side calls, `lib/forwarded.ts` in the
 * web app); Capi's web server drops the header when a visitor sends one, and the
 * API's port is never published. Anything but `admin` alone is Capi.
 */
export type Site = 'capi' | 'admin'

export const SITE_HEADER = 'x-capi-site'

/** How a request came in: through which edge, from which site. */
export interface Door {
  edge: Edge
  site: Site
}

export function readDoor(
  headers: IncomingHttpHeaders | undefined,
  edgeRequired = false,
): Door {
  return {
    edge: readEdge(headers, edgeRequired),
    site: headers?.[SITE_HEADER] === 'admin' ? 'admin' : 'capi',
  }
}
