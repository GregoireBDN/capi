/**
 * What a tap on a notification opens (#721, #1352), read by the website's
 * service worker and by the phone app: kept alone, so the service worker
 * carries nothing else.
 */

/** Where a tap leads when a notification names no page of the app. */
const HOME = '/dashboard'

/**
 * A path of this app, or the dashboard for anything else (another site, no
 * address at all).
 */
export function appPath(url: unknown): string {
  return typeof url === 'string' && /^\/([^/\\]|$)/.test(url) ? url : HOME
}
