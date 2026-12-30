export type BrowserKind =
  /** Chrome, Edge, Brave, Samsung Internet... */
  | 'chromium'
  /** Any browser on an iPhone or iPad (all WebKit). */
  | 'ios'
  /** Safari on a Mac. */
  | 'mac-safari'
  | 'other'

/**
 * The browser, as far as notifications need it. Read from the user agent:
 * the only signal Safari gives, and nothing is sent anywhere.
 */
export function detectBrowser(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0,
): { browser: BrowserKind; mobile: boolean } {
  // iPadOS asks for desktop pages: a « Mac » with a touch screen.
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (platform === 'MacIntel' && maxTouchPoints > 1)
  if (ios) return { browser: 'ios', mobile: true }

  const mobile = /Android|Mobile/.test(userAgent)
  if (/Firefox\/|FxiOS/.test(userAgent)) return { browser: 'other', mobile }
  if (/Chrome\/|Chromium\/|Edg\//.test(userAgent)) {
    return { browser: 'chromium', mobile }
  }
  if (
    /Macintosh/.test(userAgent) &&
    /Version\/[\d.]+.*Safari\//.test(userAgent)
  ) {
    return { browser: 'mac-safari', mobile: false }
  }
  return { browser: 'other', mobile }
}

/** Running as the installed app (any browser), not in a tab. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const media = (query: string) =>
    typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  return (
    media('(display-mode: standalone)') ||
    media('(display-mode: window-controls-overlay)') ||
    media('(display-mode: minimal-ui)') ||
    // iOS home screen apps.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}
