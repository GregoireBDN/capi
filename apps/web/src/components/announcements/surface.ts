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
