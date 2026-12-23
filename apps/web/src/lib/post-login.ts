/**
 * Where to go after signing in. Only the OAuth consent page (#78) and the
 * page a bank sends the user back to (#1314) ask to be returned to, through
 * `/auth?redirect=…`: anything else is ignored, so the parameter can never
 * send the owner to another page or another site.
 */
export const OAUTH_AUTHORIZE_PATH = '/oauth/authorize'
const BANK_RETURN_PATH = '/import/bank'
const RETURN_PATHS = [OAUTH_AUTHORIZE_PATH, BANK_RETURN_PATH]

/** The return path when it is one of those pages on this origin, else null. */
export function safeReturnPath(value: unknown): string | null {
  if (
    typeof value !== 'string' ||
    !RETURN_PATHS.some((path) => value.startsWith(`${path}?`))
  )
    return null
  try {
    const base = 'https://app.invalid'
    const url = new URL(value, base)
    if (url.origin !== base || !RETURN_PATHS.includes(url.pathname)) return null
    return `${url.pathname}${url.search}`
  } catch {
    return null
  }
}

/** The return path carried by the current page's `?redirect=` (browser only). */
export function postLoginReturnPath(): string | null {
  if (typeof window === 'undefined') return null
  return safeReturnPath(
    new URLSearchParams(window.location.search).get('redirect'),
  )
}
