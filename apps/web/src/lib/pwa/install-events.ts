/**
 * The browser's side of the install prompt (#539): the saved
 * `beforeinstallprompt` event (Chromium fires it once, often before React has
 * mounted, so it is caught as soon as this module loads), whether Capi is
 * installed, and the hand-over from a tab to the installed app.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface RelatedApp {
  platform: string
  url?: string
  id?: string
}

let saved: BeforeInstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) listener()
}

if (typeof window !== 'undefined') {
  // Caught by the inline head script before this module ran
  // (`INSTALL_EVENT_SCRIPT`).
  const early = (window as Window & { __capiInstallEvent?: Event })
    .__capiInstallEvent
  if (early) saved = early as BeforeInstallPromptEvent
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keeps Chrome's own mini bar away: Capi asks in its own words.
    event.preventDefault()
    saved = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    saved = null
    installedNow = true
    notify()
  })
}

export function subscribeInstallEvents(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** A snapshot for `useSyncExternalStore`: changes when an event arrives. */
export function installEventsSnapshot(): string {
  return `${saved ? 'prompt' : ''}|${installedNow ? 'installed' : ''}`
}

export function canPromptInstall(): boolean {
  return saved !== null
}

export function justInstalled(): boolean {
  return installedNow
}

/** Replays the browser's install dialog; true when the owner accepted. */
export async function promptInstall(): Promise<boolean> {
  const event = saved
  if (!event) return false
  saved = null
  notify()
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome === 'accepted'
}

/**
 * Whether this origin's installed app exists (Chromium only; the manifest's
 * `related_applications` names itself). Null where the browser cannot tell.
 */
export async function isInstalled(): Promise<boolean | null> {
  if (installedNow) return true
  const nav = navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<RelatedApp[]>
  }
  if (typeof nav.getInstalledRelatedApps !== 'function') return null
  try {
    const apps = await nav.getInstalledRelatedApps()
    return apps.some((app) => app.platform === 'webapp')
  } catch {
    return null
  }
}

/** The manifest's `protocol_handlers` scheme (`/open` reads it back). */
export const HANDOFF_SCHEME = 'web+capi'

/** The address that opens `path` in the installed app (computer). */
export function handoffUrl(path: string): string {
  return `${HANDOFF_SCHEME}:${path}`
}

/** Opens the current page in the installed app. */
export function openInInstalledApp() {
  const { pathname, search, hash } = window.location
  window.location.href = handoffUrl(`${pathname}${search}${hash}`)
}
