import { useSyncExternalStore } from 'react'
import { ROUTES } from './routes'

/** The page left for Réglages, as it was (its month, its filters). */
export interface PageBefore {
  to: string
  search?: Record<string, unknown>
}

// A settings page opened by its address goes back to the dashboard.
const HOME: PageBefore = { to: ROUTES.dashboard }

let page = HOME
const listeners = new Set<() => void>()

/** Called by the shell on every page that is not a setting's (browser only). */
export function setPageBeforeSettings(next: PageBefore) {
  page = next
  listeners.forEach((tell) => tell())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Where Réglages goes back to, on every width. */
export const usePageBeforeSettings = (): PageBefore =>
  useSyncExternalStore(
    subscribe,
    () => page,
    () => HOME,
  )
