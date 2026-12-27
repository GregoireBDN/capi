/**
 * The plain rules of this phone's notifications (#1352), without the
 * phone: what Réglages says of it, which phone the app registered, and the
 * pages a tap opens. The phone's side is `push.ts`.
 */
import { appPath } from '@capi/shared/notification-tap'

/**
 * `unsupported`: not the installed app (Expo Go, a browser). `denied`: the
 * iPhone's own settings refuse Capi, and only they can allow it again.
 */
export type PushState = 'unsupported' | 'denied' | 'on' | 'off'

/** What the iPhone says of Capi's permission. */
export type Permission = 'granted' | 'denied' | 'undetermined'

export function pushState(now: {
  installed: boolean
  permission: Permission
  /** The id the API gave this phone for the signed-in user, if any. */
  device: string | null
}): PushState {
  if (!now.installed) return 'unsupported'
  if (now.permission === 'denied') return 'denied'
  return now.permission === 'granted' && now.device ? 'on' : 'off'
}

const ID = /^[0-9a-f-]{36}$/

/**
 * The registered phone as it is kept, `<user>:<id>`: one user's, so the
 * next person to sign in on this phone starts switched off.
 */
export const keptPhoneText = (userId: string, id: string) => `${userId}:${id}`

/** The id kept for `userId`; null when none, or another user's. */
export function keptPhoneOf(
  text: string | null,
  userId: string,
): string | null {
  const id = keptPhoneId(text)
  return id && text === keptPhoneText(userId, id) ? id : null
}

/** The id kept, whoever it is for: what signing out takes off. */
export function keptPhoneId(text: string | null): string | null {
  const id = text?.slice(text.lastIndexOf(':') + 1) ?? ''
  return ID.test(id) ? id : null
}

/** Apple's token as the API takes it: hexadecimal, nothing else. */
export const isAppleToken = (token: unknown): token is string =>
  typeof token === 'string' && /^[0-9a-f]{64,200}$/.test(token)

/**
 * The pages a tap opens, in order. Addresses are the web's; « Noter ma
 * journée » asks the web's dashboard to open its add sheet, which is the
 * app's `/ajouter` panel.
 */
export function tapPages(url: unknown): string[] {
  const path = appPath(url)
  const [page, query = ''] = path.split('?')
  if (page !== '/dashboard') return [path]
  return new URLSearchParams(query).get('add') === 'expense'
    ? ['/', '/ajouter']
    : ['/']
}
