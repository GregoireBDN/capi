import { useSyncExternalStore } from 'react'
import { currentMonth, isMonth } from '@capi/shared/calendar'

/**
 * The month Budget shows: this month until another is chosen (the owner,
 * 2026-12-11: Budget is about this month, even when the data stops earlier).
 * Kept while the app runs, like the web's address.
 */
let chosen: string | null = null
const listeners = new Set<() => void>()

export function setBudgetMonth(month: string) {
  chosen = isMonth(month) && month < currentMonth() ? month : null
  listeners.forEach((listener) => listener())
}

export const useBudgetMonth = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => chosen,
    () => chosen,
  ) ?? currentMonth()
