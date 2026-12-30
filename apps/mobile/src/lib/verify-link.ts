/**
 * The link that verifies an address, tapped in its email and handed over by
 * the iPhone (Associated Domains, `app.config.ts`): the app sends it itself,
 * from its own session (#1747). It is kept here, in memory only, until the
 * waiting screen is there to send it: at once when it is open, after the
 * sign-in when it is not.
 */
let kept: string | null = null
const listeners = new Set<() => void>()

/** The token of a verification link's address; null for any other. */
export function verifyLinkToken(address: string): string | null {
  return (
    /^https:\/\/[^/]+\/verify-email\/?\?(?:[^#]*&)?token=([\w-]+)/.exec(
      address,
    )?.[1] ?? null
  )
}

export function keepVerifyLink(token: string | null) {
  kept = token
  for (const listener of listeners) listener()
}

export const keptVerifyLink = () => kept

export function onVerifyLink(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
