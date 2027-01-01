import { useSyncExternalStore } from 'react'

/**
 * « Lire les réponses à voix haute » (#1677): off by default, and kept by
 * this browser only, since it is about who can hear. Forgotten on sign-out.
 */
const ALWAYS = 'capi.read-aloud'
/** The word about the silent mode was said on this iPhone. */
const TOLD = 'capi.read-aloud-silent'

const listeners = new Set<() => void>()

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function keep(key: string, on: boolean): void {
  try {
    if (on) window.localStorage.setItem(key, '1')
    else window.localStorage.removeItem(key)
  } catch {
    // Private browsing without storage: nothing is kept.
  }
}

export function setReadsAloud(on: boolean): void {
  keep(ALWAYS, on)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useReadsAloud = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => read(ALWAYS),
    () => false,
  )

/** True the first time only. */
export function firstListen(): boolean {
  if (read(TOLD)) return false
  keep(TOLD, true)
  return true
}
