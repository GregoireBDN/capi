import {
  notificationsControllerPushKey,
  notificationsControllerSubscribe,
  notificationsControllerTest,
} from '#/api'
import { detectBrowser, isStandalone } from './browser'

/**
 * This device's notifications (#721): Web Push through the service worker.
 * iPhone and iPad allow it only in the installed app (iOS 16.4+); the
 * service worker is registered in production builds only, previews
 * included. Signing out does not unsubscribe: the device stays the user's
 * until the push service says it is gone.
 */

/** Where this device stands. */
export type PushState =
  /** No Web Push here (old browser, no service worker, `pnpm dev`). */
  | 'unsupported'
  /** An iPhone or iPad in Safari: add Capi to the home screen first. */
  | 'install-first'
  /** The user refused notifications in the browser's settings. */
  | 'denied'
  | 'off'
  | 'on'

function hasPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

function ios(): boolean {
  return (
    detectBrowser(
      navigator.userAgent,
      navigator.platform,
      navigator.maxTouchPoints,
    ).browser === 'ios'
  )
}

/** The service worker's registration, when one controls the app. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!hasPush()) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

/** This device's state and, when subscribed, its endpoint. */
export async function readPushState(): Promise<{
  state: PushState
  endpoint: string | null
}> {
  if (typeof window === 'undefined') {
    return { state: 'unsupported', endpoint: null }
  }
  if (!hasPush()) {
    return {
      state: ios() && !isStandalone() ? 'install-first' : 'unsupported',
      endpoint: null,
    }
  }
  const worker = await registration()
  if (!worker) return { state: 'unsupported', endpoint: null }
  if (Notification.permission === 'denied') {
    return { state: 'denied', endpoint: null }
  }
  const subscription = await worker.pushManager.getSubscription()
  return subscription
    ? { state: 'on', endpoint: subscription.endpoint }
    : { state: 'off', endpoint: null }
}

/** A base64url key as the bytes `applicationServerKey` takes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** A name the user recognises their device by, from the user agent. */
export function deviceName(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0,
): string {
  if (/iPad/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1))
    return 'iPad'
  if (/iPhone|iPod/.test(userAgent)) return 'iPhone'
  if (/Android/.test(userAgent)) return 'Android'
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'Mac'
  if (/Windows/.test(userAgent)) return 'PC Windows'
  if (/Linux|CrOS/.test(userAgent)) return 'Ordinateur'
  return 'Appareil'
}

/**
 * Asks the permission (from a tap, as iOS requires), subscribes this device
 * with the server's key and saves it. Returns the new state.
 */
export async function turnPushOn(): Promise<{
  state: PushState
  endpoint: string | null
}> {
  const worker = await registration()
  if (!worker) return { state: 'unsupported', endpoint: null }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return {
      state: permission === 'denied' ? 'denied' : 'off',
      endpoint: null,
    }
  }
  const { data: key } = await notificationsControllerPushKey({
    throwOnError: true,
  })
  let subscription = await worker.pushManager.getSubscription()
  const serverKey = base64UrlToBytes(key.publicKey)
  if (subscription && !sameKey(subscription, serverKey)) {
    // Subscribed with another key (a reset server): subscribe again.
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: serverKey,
  })
  const json = subscription.toJSON()
  await notificationsControllerSubscribe({
    body: {
      endpoint: subscription.endpoint,
      keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
      deviceName: deviceName(
        navigator.userAgent,
        navigator.platform,
        navigator.maxTouchPoints,
      ),
    },
    throwOnError: true,
  })
  return { state: 'on', endpoint: subscription.endpoint }
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options.applicationServerKey
  if (!current) return false
  const bytes = new Uint8Array(current)
  return bytes.length === key.length && bytes.every((b, i) => b === key[i])
}

/**
 * Stops this device's notifications in the browser. The server forgets it
 * at the next push, when the push service answers that it is gone.
 */
export async function turnPushOff(): Promise<void> {
  const worker = await registration()
  const subscription = await worker?.pushManager.getSubscription()
  await subscription?.unsubscribe()
}

/** « Envoyer un essai »: a push to this device, right away. */
export async function sendTestPush(endpoint: string) {
  const { data } = await notificationsControllerTest({
    body: { endpoint },
    throwOnError: true,
  })
  return data.status
}
