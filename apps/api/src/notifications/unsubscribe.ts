import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '#/config/env'

/**
 * « Ne plus recevoir » (#580): each notification email carries a link that
 * stops that kind by email, without signing in. The link names the user and
 * the kind, signed with a key derived from `JWT_SECRET`, so nobody can stop
 * another user's emails; it does nothing else (no sign-in, no reading).
 */
function signature(userId: string, kind: string): string {
  const key = createHmac('sha256', env.JWT_SECRET!)
    .update('capi:unsubscribe')
    .digest()
  return createHmac('sha256', key)
    .update(`${userId}:${kind}`)
    .digest('base64url')
}

export function unsubscribeToken(userId: string, kind: string): string {
  return signature(userId, kind)
}

export function isValidUnsubscribeToken(
  userId: string,
  kind: string,
  token: string,
): boolean {
  const expected = Buffer.from(signature(userId, kind))
  const given = Buffer.from(token)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

/** The page of the web app that asks « Ne plus recevoir ? » (one tap). */
export function unsubscribeUrl(userId: string, kind: string): string {
  const url = new URL('/ne-plus-recevoir', env.APP_URL)
  url.searchParams.set('u', userId)
  url.searchParams.set('k', kind)
  url.searchParams.set('t', unsubscribeToken(userId, kind))
  return url.toString()
}
