import { useSyncExternalStore } from 'react'

/**
 * Capi's opening (#1529): a cover over the app from the first frame, the
 * launch screen's mark at the same place, until the first page is ready
 * under it. « Réessayer » on the opening's error screen brings it back.
 */

/** Where a page drew Capi's name, in the window. */
export interface Place {
  x: number
  y: number
  width: number
  height: number
  /** The page is in the action colour: the cover turns blue before it goes. */
  blue?: boolean
}

/** How the cover goes away. */
export type Leaving =
  /** The mark opens into the name, which travels to the page's own. */
  | 'carry'
  /** The mark opens into the name, which melts into the page. */
  | 'dissolve'
  /** The cover fades, the mark as it is. */
  | 'fade'

/**
 * A failure is not announced by the name; a page that draws the name gets
 * it carried there, the lock over a failure too. « Réduire les animations »
 * only fades.
 */
export function leavingBy(now: {
  still: boolean
  named: boolean
  failed: boolean
}): Leaving {
  if (now.still) return 'fade'
  if (now.named) return 'carry'
  return now.failed ? 'fade' : 'dissolve'
}

/** How long the cover takes to come back over an error screen. */
export const COVERS_IN_MS = 160

/** The least the loader is seen when it comes back, so it never blinks. */
export const SEEN_AGAIN_MS = 600

/** How long the cover still waits once the page is ready. */
export function waitBeforeLeaving(now: {
  again: boolean
  shownFor: number
}): number {
  return now.again ? Math.max(0, SEEN_AGAIN_MS - now.shownFor) : 0
}

interface Opening {
  /** The cover is over the app. */
  covered: boolean
  /** It came back after the first one: it fades in. */
  again: boolean
  /** The cover carries the name: a page keeps its own unseen meanwhile. */
  carries: boolean
}

let opening: Opening = { covered: true, again: false, carries: true }
const watchers = new Set<() => void>()

function set(next: Partial<Opening>) {
  opening = { ...opening, ...next }
  for (const watcher of watchers) watcher()
}

function watch(watcher: () => void) {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

const read = () => opening

export const useOpening = () => useSyncExternalStore(watch, read, read)

/** The loader again, over what failed to open. */
export const coverAgain = () => set({ covered: true, again: true })

/** The cover is gone: the page is the one seen. */
export const uncover = () => set({ covered: false })

/** Whether the cover carries the name, known once the phone's setting is. */
export function setCarries(carries: boolean) {
  if (carries !== opening.carries) set({ carries })
}

/** A page's name stays unseen while the cover brings its own there. */
export const hidesName = (now: Opening) => now.covered && now.carries

/** Asks a page where its name is now; `null` when it is no longer drawn. */
type Asking = () => Promise<Place | null>

const names = new Map<symbol, { ask: Asking; front: boolean }>()

/** A page draws the name and can say where, or (`null`) no longer does. */
export function setNamePlace(owner: symbol, ask: Asking | null, front = false) {
  if (ask) names.set(owner, { ask, front })
  else names.delete(owner)
}

/** Where the name is on what is seen now: the lock's before the page's. */
export function namePlace(): Promise<Place | null> {
  let asked: Asking | null = null
  for (const { ask, front } of names.values()) {
    asked = ask
    if (front) break
  }
  return asked ? asked() : Promise.resolve(null)
}
