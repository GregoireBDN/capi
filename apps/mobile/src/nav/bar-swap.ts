import { useSyncExternalStore } from 'react'

/**
 * A page's own bar in the tab bar's place: while several operations are
 * selected (#1510), the tab bar leaves and the page draws its bar there, as
 * the iPhone does for a selection.
 */
let swapped = false
const listeners = new Set<() => void>()

export function swapTabBar(on: boolean) {
  if (swapped === on) return
  swapped = on
  listeners.forEach((listener) => listener())
}

export const useTabBarSwapped = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => swapped,
    () => swapped,
  )
