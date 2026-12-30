/// <reference lib="webworker" />
/**
 * Hand-written service worker, emitted as `/sw.js` by the Vite plugin in
 * `plugins/service-worker.ts` (production client build only).
 *
 * Security first: only the static app shell is cached. `/api/*`, non-GET and
 * cross-origin requests are not intercepted, and server-rendered pages are
 * never stored (network first, offline page as the only fallback). See
 * `../routing.ts` for the decisions and docs/domain/pwa.md for the overview.
 *
 * Must stay self-contained: the plugin fails the build if this chunk imports
 * anything (it is registered as a classic script).
 */
import {
  answeredWithin,
  NAVIGATION_TIMEOUT_MS,
  OFFLINE_URL,
  PRECACHE_GAP_MS,
  precacheMode,
  routeRequest,
  shellCacheName,
  staleCaches,
} from '../routing'
import type { PrecacheManifest } from '../routing'
import { readWorkerRequest, versionReply } from '../messages'
import { appPath } from '@capi/shared/notification-tap'
import { readPush } from '../push'

declare const self: ServiceWorkerGlobalScope
/** Replaced at build time with the precache manifest (JSON literal). */
declare const __SW_MANIFEST__: PrecacheManifest
/** Replaced at build time with the build id the page carries too (#676). */
declare const __CAPI_BUILD_ID__: string

const manifest = __SW_MANIFEST__
const CACHE = shellCacheName(manifest.version)
const precached = new Set(manifest.urls)

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      // One file at a time, never the whole shell at once (`PRECACHE_GAP_MS`).
      // The cache is named after the shell's content, so what an install cut
      // short already fetched is kept: the next one goes on from there.
      for (const url of manifest.urls) {
        if (await cache.match(url)) continue
        // No cookies on precache requests.
        const response = await fetch(url, {
          credentials: 'omit',
          cache: precacheMode(url),
        })
        if (!response.ok || response.redirected) {
          throw new Error(`Precache failed for ${url} (${response.status})`)
        }
        await cache.put(url, response)
        await pause(PRECACHE_GAP_MS)
      }
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        staleCaches(keys, CACHE).map((key) => caches.delete(key)),
      )
      // Take control of pages opened before the first install.
      await self.clients.claim()
    })(),
  )
})

// New versions wait until the page activates them: silently when the page
// already runs this build, after the "Nouvelle version" toast
// otherwise (see `lib/pwa/service-worker-registration.ts`).
self.addEventListener('message', (event) => {
  const request = readWorkerRequest(event.data)
  if (request === 'SKIP_WAITING') {
    void self.skipWaiting()
  } else if (request === 'GET_VERSION') {
    event.ports[0]?.postMessage(versionReply(__CAPI_BUILD_ID__))
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const strategy = routeRequest(request, {
    origin: self.location.origin,
    precached,
  })

  if (strategy === 'precache') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        const pathname = new URL(request.url).pathname
        return (await cache.match(pathname)) ?? fetch(request)
      })(),
    )
    return
  }

  if (strategy === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          // Never cached: server-rendered pages may contain financial data.
          return await answeredWithin(fetch(request), NAVIGATION_TIMEOUT_MS)
        } catch {
          const cache = await caches.open(CACHE)
          return (await cache.match(OFFLINE_URL)) ?? Response.error()
        }
      })(),
    )
  }
  // 'passthrough': not intercepted, the browser handles it as without a SW.
})

// Notifications (#721): every push shows a notification (iOS revokes a
// subscription that pushes silently) and sets the app badge the server
// counted (« À revoir »). Nothing is cached or stored.
self.addEventListener('push', (event) => {
  const shown = readPush(event.data?.text() ?? null)
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(shown.title, shown.options)
      if (shown.badge === null || !('setAppBadge' in self.navigator)) return
      try {
        if (shown.badge > 0) await self.navigator.setAppBadge(shown.badge)
        else await self.navigator.clearAppBadge()
      } catch {
        // The badge is a nicety: never fail the push for it.
      }
    })(),
  )
})

// A tap opens the page the push named, in the open app when there is one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data as { url?: unknown } | null
  const url = new URL(appPath(data?.url), self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      const open = windows.find(
        (client) => new URL(client.url).origin === self.location.origin,
      )
      if (open) {
        await open.focus()
        await open.navigate(url)
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
