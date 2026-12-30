/**
 * What the web server tells the API of the request it serves, beside the
 * cookies: the browser's address, its edge and the site it is on.
 */

/**
 * The header Caddy sets on every request it forwards, overwriting the
 * client's: `public` or `tailnet` (ADR 0010, #568). The `/api` proxy passes
 * it on as is; SSR calls send it on too, so the API refuses the admin
 * account on the public edge whichever way the call reaches it.
 */
export const EDGE_HEADER = 'x-capi-edge'

/**
 * Which of Capi's two sites this server is (#1764): `vite build --mode admin`
 * makes the admin's own (#1682). Its server names itself on everything it
 * sends the API, which then refuses the admin account on Capi. The `/api`
 * proxy drops the header when a visitor sends one.
 */
export const SITE_HEADER = 'x-capi-site'

export function siteHeader(): { [SITE_HEADER]?: 'admin' } {
  return import.meta.env.MODE === 'admin' ? { [SITE_HEADER]: 'admin' } : {}
}

/**
 * The `X-Forwarded-For` header naming the browser and the `X-Capi-Edge`
 * header naming its edge (#568), when known, and the admin site's own name
 * (#1764).
 */
export function forwardedFor(target: { clientIp?: string; edge?: string }): {
  'x-forwarded-for'?: string
  [EDGE_HEADER]?: string
  [SITE_HEADER]?: 'admin'
} {
  return {
    ...(target.clientIp ? { 'x-forwarded-for': target.clientIp } : {}),
    ...(target.edge ? { [EDGE_HEADER]: target.edge } : {}),
    ...siteHeader(),
  }
}
