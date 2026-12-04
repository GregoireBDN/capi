/**
 * What a push carries and what a tap opens (#721), kept pure so the service
 * worker and the specs share it. The server sends `{ title, body?, url,
 * badge? }` (`apps/api/src/notifications/web-push.service.ts`); the text
 * never carries an amount, the detail opens in Capi.
 */

export interface ShownNotification {
  title: string
  options: NotificationOptions & { data: { url: string } }
  /** The app badge to set, 0 to clear it, null to leave it. */
  badge: number | null
}

const FALLBACK_TITLE = 'Capi'
const HOME = '/dashboard'

/** A path of this app, or the dashboard for anything else. */
export function appPath(url: unknown): string {
  return typeof url === 'string' && /^\/([^/\\]|$)/.test(url) ? url : HOME
}

/**
 * The notification a push shows. Always one, even for an empty or broken
 * push: iOS revokes the subscription of a site that pushes silently.
 */
export function readPush(text: string | null): ShownNotification {
  let data: Record<string, unknown> = {}
  try {
    const parsed: unknown = text ? JSON.parse(text) : {}
    if (typeof parsed === 'object' && parsed !== null) {
      data = parsed as Record<string, unknown>
    }
  } catch {
    // Not JSON: the fallback below.
  }
  const title =
    typeof data.title === 'string' && data.title.trim()
      ? data.title
      : FALLBACK_TITLE
  const badge =
    typeof data.badge === 'number' &&
    Number.isInteger(data.badge) &&
    data.badge >= 0
      ? data.badge
      : null
  return {
    title,
    options: {
      ...(typeof data.body === 'string' && data.body
        ? { body: data.body }
        : {}),
      icon: '/icons/icon-192.png',
      data: { url: appPath(data.url) },
    },
    badge,
  }
}
