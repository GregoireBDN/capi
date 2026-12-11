/**
 * Registers `/sw.js` (emitted by `plugins/service-worker.ts` in production
 * builds only) and handles new versions (#676).
 *
 * The page and the worker of one build share a build id. When a new worker
 * waits, the page asks its build id:
 * - the same as the page's: the page already runs that version (it was loaded
 *   after the deploy, its new chunks came from the network), so the worker is
 *   activated at once, without a toast and without reloading this page;
 * - another one, or no answer: the "Nouvelle version disponible" toast; on
 *   "Recharger" the worker takes over and the page reloads.
 * Activating a newer worker behind the user's back (skipWaiting on install)
 * would delete the previous precache while an old page may still lazy-load
 * chunks that the new deploy no longer serves.
 *
 * Whether to reload is decided when the controller changes, not at
 * registration: a page claimed after it loaded must still reload for a later
 * version, and a page already current never reloads.
 */
import { trustedScriptURL } from '#/lib/trusted-types'
import { GET_VERSION, SKIP_WAITING, readVersionReply } from '#/sw/messages'

/** Replaced at build time (`plugins/service-worker.ts`). */
declare const __CAPI_BUILD_ID__: string

export const SERVICE_WORKER_URL = '/sw.js'

/** Only in production builds, on secure contexts (localhost counts). */
export function shouldRegisterServiceWorker(env: {
  production: boolean
  secureContext: boolean
  supported: boolean
}): boolean {
  return env.production && env.secureContext && env.supported
}

/**
 * An installed app is rarely reloaded: brought back to the front, it looks
 * for a new version each time, at most this often (#1006; it was hourly, so
 * a deploy went unseen for up to an hour).
 */
export const MIN_CHECK_GAP_MS = 30 * 1000
/** And this often while it stays in front. */
export const CHECK_EVERY_MS = 5 * 60 * 1000
/** A worker that has not answered by then is treated as unknown. */
const VERSION_TIMEOUT_MS = 2000
/** After "Recharger", reload anyway if the worker has not taken over. */
const RELOAD_FALLBACK_MS = 3000

export type WaitingWorkerAction =
  /** First install: the worker activates by itself. */
  | 'none'
  /** The page already runs this version: activate it silently. */
  | 'activate'
  /** A newer (or unknown) version: show the toast. */
  | 'offer'

export function waitingWorkerAction(input: {
  /** The page has a controller (an older worker), so this is an update. */
  controlled: boolean
  pageBuild: string
  /** The waiting worker's build id, null when it did not answer. */
  workerBuild: string | null
}): WaitingWorkerAction {
  if (!input.controlled) return 'none'
  return input.workerBuild === input.pageBuild ? 'activate' : 'offer'
}

export function shouldReloadOnControllerChange(input: {
  /** "Recharger" was pressed on this page. */
  clicked: boolean
  /** The page had a controller before this change (else: first install). */
  hadController: boolean
  pageBuild: string
  /** The new controller's build id, null when it did not answer. */
  workerBuild: string | null
}): boolean {
  if (input.clicked) return true
  // The first install's `clients.claim()` never reloads the page.
  if (!input.hadController) return false
  // Another tab activated a version: reload unless this page already runs it.
  return input.workerBuild !== input.pageBuild
}

export function shouldCheckForUpdate(input: {
  visible: boolean
  now: number
  /** When the last check started (ms). */
  lastCheck: number
}): boolean {
  return input.visible && input.now - input.lastCheck >= MIN_CHECK_GAP_MS
}

/** Asks a worker its build id; null if it does not answer in time. */
function askBuild(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timer = window.setTimeout(() => {
      channel.port1.close()
      resolve(null)
    }, VERSION_TIMEOUT_MS)
    channel.port1.onmessage = (event: MessageEvent) => {
      window.clearTimeout(timer)
      channel.port1.close()
      resolve(readVersionReply(event.data))
    }
    try {
      worker.postMessage({ type: GET_VERSION }, [channel.port2])
    } catch {
      window.clearTimeout(timer)
      resolve(null)
    }
  })
}

export interface ServiceWorkerHandlers {
  /** A newer version is installed and waiting; call `activate` to switch. */
  onUpdateReady: (activate: () => void) => void
}

export async function registerServiceWorker({
  onUpdateReady,
}: ServiceWorkerHandlers): Promise<void> {
  const shouldRegister = shouldRegisterServiceWorker({
    production: import.meta.env.PROD,
    secureContext: window.isSecureContext,
    supported: 'serviceWorker' in navigator,
  })
  if (!shouldRegister) return

  const pageBuild = __CAPI_BUILD_ID__
  const container = navigator.serviceWorker
  let clicked = false
  let reloading = false
  const reload = () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  }

  let controlled = container.controller !== null
  container.addEventListener('controllerchange', () => {
    const hadController = controlled
    const controller = container.controller
    controlled = controller !== null
    if (clicked) {
      reload()
      return
    }
    if (!controller) return
    void askBuild(controller).then((workerBuild) => {
      if (
        shouldReloadOnControllerChange({
          clicked,
          hadController,
          pageBuild,
          workerBuild,
        })
      ) {
        reload()
      }
    })
  })

  const registration = await container.register(
    trustedScriptURL(SERVICE_WORKER_URL),
    {
      scope: '/',
    },
  )

  const activate = () => {
    clicked = true
    // The worker waiting now, not the one seen when the toast was shown: it
    // may have been replaced by a newer deploy or activated by another tab.
    const waiting = registration.waiting
    if (!waiting) {
      reload()
      return
    }
    waiting.postMessage({ type: SKIP_WAITING })
    window.setTimeout(reload, RELOAD_FALLBACK_MS)
  }

  const handleWaiting = async (worker: ServiceWorker | null) => {
    if (!worker) return
    const action = waitingWorkerAction({
      controlled: container.controller !== null,
      pageBuild,
      workerBuild: await askBuild(worker),
    })
    if (action === 'activate') {
      worker.postMessage({ type: SKIP_WAITING })
    } else if (action === 'offer') {
      onUpdateReady(activate)
    }
  }

  void handleWaiting(registration.waiting)
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') void handleWaiting(installing)
    })
  })

  watchForUpdates(registration, () => handleWaiting(registration.waiting))
}

/**
 * An installed PWA can stay open for days without a full navigation: look for
 * a new version whenever it comes back to the front (and every few minutes
 * while it stays there), and offer again a version still waiting whose toast
 * was swiped away.
 */
function watchForUpdates(
  registration: ServiceWorkerRegistration,
  offerWaiting: () => Promise<void>,
): void {
  // `register()` has just checked.
  let lastCheck = Date.now()
  const check = () => {
    const visible = document.visibilityState === 'visible'
    if (!shouldCheckForUpdate({ visible, now: Date.now(), lastCheck })) return
    lastCheck = Date.now()
    registration.update().catch(() => {})
  }
  const onReturn = () => {
    if (document.visibilityState !== 'visible') return
    void offerWaiting()
    check()
  }
  document.addEventListener('visibilitychange', onReturn)
  // Safari can restore the app from its page cache, and a phone that was
  // offline at the last check finds the deploy when it is back.
  window.addEventListener('pageshow', onReturn)
  window.addEventListener('online', check)
  window.setInterval(check, CHECK_EVERY_MS)
}
