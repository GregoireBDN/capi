import { MINUTE_MS } from '@capi/shared/durations'

/** When « Importer » last read everything, on this device. */
const KEY = 'capi.sync-all.at'

/** How long the card stays away after a read that went well. */
const QUIET_MS = 60 * MINUTE_MS

/** Whether everything was read less than an hour ago, on this device. */
export function readLately(now: number = Date.now()): boolean {
  try {
    const at = Number(window.localStorage.getItem(KEY))
    return at > 0 && now - at < QUIET_MS
  } catch {
    // No storage (private mode): the card simply stays.
    return false
  }
}

export function rememberRead(now: number = Date.now()) {
  try {
    window.localStorage.setItem(KEY, String(now))
  } catch {
    // Nothing to remember it in.
  }
}
