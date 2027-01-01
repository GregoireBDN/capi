import type { AnnouncementSurface } from '@capi/shared/announcements'

/**
 * Where the site is opened, for what a message can offer there: the app is
 * installed on an iPhone, or scanned with one from a computer. A tablet,
 * which may say it is a Mac, and Android are offered neither.
 */
export function surfaceOf({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): AnnouncementSurface {
  if (/iPhone|iPod/.test(userAgent)) return 'iphone'
  const computer = /Macintosh|Windows NT|X11|CrOS/.test(userAgent)
  const tablet = /Macintosh/.test(userAgent) && maxTouchPoints > 1
  return computer && !tablet && !/Android/.test(userAgent)
    ? 'computer'
    : 'other'
}

/**
 * The major version of iOS, null when the browser does not tell (#1866).
 * Since iOS 26 Safari freezes the system's version at 18 and tells its own,
 * the same as the system's; other browsers tell the system's. Capi on the
 * home screen has no version of its own to read.
 */
export function iosOf({
  userAgent,
}: Pick<Navigator, 'userAgent'>): number | null {
  const safari = /Version\/(\d+)/.exec(userAgent)
  if (safari) return Number(safari[1])
  const system = Number(/iPhone OS (\d+)_/.exec(userAgent)?.[1])
  return !system || system === FROZEN_AT ? null : system
}

/** What a browser says from iOS 18 on, whatever the version. */
const FROZEN_AT = 18
