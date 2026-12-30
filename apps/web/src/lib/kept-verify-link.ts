const KEY = 'capi.verify-link'

/** The tab's own store: gone with the tab, never sent anywhere. */
const store = () => (typeof window === 'undefined' ? null : sessionStorage)

/**
 * The link that verifies an address, opened where nobody was signed in to
 * its account (#1747): kept for the time of signing in, then sent again by
 * the page that waits for it.
 */
export const keepVerifyLink = (token: string) => store()?.setItem(KEY, token)

export const keptVerifyLink = (): string | null => store()?.getItem(KEY) ?? null

export const forgetVerifyLink = () => store()?.removeItem(KEY)
