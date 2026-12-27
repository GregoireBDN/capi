import { registerDecorator, type ValidationOptions } from 'class-validator'

/**
 * The push services a browser subscribes with (#764): the API only ever
 * sends to these hosts, so a user cannot make it call another address
 * (an internal one in particular). Checked on the parsed URL: https, port
 * 443, no user or password, and the host exactly one of these or a
 * sub-domain of a `.`-prefixed one. Checked against what Chrome (and every
 * Chromium browser), Safari / iOS, Firefox and Edge give, December 2026.
 */
const PUSH_SERVICE_HOSTS: readonly string[] = [
  // Chrome, Android, Brave, Opera, Samsung Internet: Firebase Cloud Messaging.
  'fcm.googleapis.com',
  // Safari on macOS and iOS / iPadOS (web.push.apple.com).
  '.push.apple.com',
  // Firefox: Mozilla autopush.
  'updates.push.services.mozilla.com',
  // Edge: Windows Push Notification Services (wns2-xxx.notify.windows.com).
  '.notify.windows.com',
]

/**
 * Apple's push service for the installed app (#1501), one host for the
 * stores and TestFlight and one for a development build: the only two the
 * native channel ever calls.
 */
export const APNS_HOSTS = {
  production: 'api.push.apple.com',
  sandbox: 'api.sandbox.push.apple.com',
} as const

/** Whether `endpoint` is a Web Push subscription of Safari (web.push.apple.com). */
export function isAppleWebPushEndpoint(endpoint: string): boolean {
  return (
    isPushServiceEndpoint(endpoint) &&
    new URL(endpoint).hostname.endsWith('.push.apple.com')
  )
}

/** Whether `endpoint` is a device's URL at a known push service. */
export function isPushServiceEndpoint(endpoint: unknown): boolean {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:') return false
  if (url.username !== '' || url.password !== '') return false
  // The URL parser drops the default port: anything left is another port.
  if (url.port !== '') return false
  const host = url.hostname
  return PUSH_SERVICE_HOSTS.some((allowed) =>
    allowed.startsWith('.')
      ? host.endsWith(allowed) && host.length > allowed.length
      : host === allowed,
  )
}

/** Validation: the value is a URL at a known push service (400 otherwise). */
export function IsPushServiceEndpoint(options?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isPushServiceEndpoint',
      target: object.constructor,
      propertyName,
      options: {
        message: `${propertyName} must be a URL of a known push service`,
        ...options,
      },
      validator: { validate: (value: unknown) => isPushServiceEndpoint(value) },
    })
  }
}
