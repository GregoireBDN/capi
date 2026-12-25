import { useSyncExternalStore } from 'react'
import type { PendingEntry } from '@capi/shared/offline-queue'

/**
 * Whether Capi is open without a network (#1353): the screens then show what
 * the phone keeps, and adding keeps the entry instead of sending it.
 */
let offline = false
const listeners = new Set<() => void>()

export function setOffline(next: boolean) {
  if (next === offline) return
  offline = next
  listeners.forEach((run) => run())
}

export const isOffline = () => offline

export const useOffline = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    isOffline,
    isOffline,
  )

let correcting: PendingEntry | null = null

/** The waiting entry the add panel is about to open on. */
export function correctNext(entry: PendingEntry) {
  correcting = entry
}

/** Taken once by the panel: the next one opens on a blank entry. */
export function takeCorrected(): PendingEntry | null {
  const entry = correcting
  correcting = null
  return entry
}
