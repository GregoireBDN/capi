/** A Mac with a mouse (the Claude app's link), not an iPad. */
export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints === 0
}
