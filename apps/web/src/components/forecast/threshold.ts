import { useCallback, useSyncExternalStore } from 'react'
import { DEFAULT_THRESHOLD_CENTS, storedThreshold } from '@capi/shared/forecast'
import { getMovedItem } from '#/lib/legacy-storage'

/**
 * Low-balance threshold of the forecast: a per-browser convenience kept in
 * localStorage (default 0 €), sent to the API as signed cents. Storage can be
 * unavailable (private mode, quota): every access is guarded.
 */

export const THRESHOLD_STORAGE_KEY = 'capi.forecast.thresholdCents'
const CHANGE_EVENT = 'capi:forecast-threshold'

export function readStoredThreshold(): number {
  try {
    return storedThreshold(
      getMovedItem(THRESHOLD_STORAGE_KEY, 'finances.forecast.thresholdCents'),
    )
  } catch {
    return DEFAULT_THRESHOLD_CENTS
  }
}

export function storeThreshold(cents: number): void {
  try {
    window.localStorage.setItem(THRESHOLD_STORAGE_KEY, String(cents))
  } catch {
    // Not persisted; the value still applies to this page.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

/** The saved threshold (0 during SSR) and its setter, shared across the app. */
export function useForecastThreshold(): [number, (cents: number) => void] {
  const cents = useSyncExternalStore(
    subscribe,
    readStoredThreshold,
    () => DEFAULT_THRESHOLD_CENTS,
  )
  return [cents, useCallback(storeThreshold, [])]
}
