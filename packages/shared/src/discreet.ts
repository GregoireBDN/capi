/**
 * « Mode discret » (#888): whether every amount is hidden right now. The
 * money formatters read it here; each app remembers the choice its own way
 * and hands it over with `applyDiscreet` (`@capi/ui/lib/discreet` on the
 * web). Off by default, and always off on the server.
 */

/**
 * What an amount reads while the mode is on: always the same length, without
 * « € ». U+E000 is drawn by the picture font of the web's `globals.css`
 * (`fonts/capi-hidden-amount.woff2`, `scripts/hidden-amount-font.py`) as a
 * round pill under a real blur (« Brume douce », the owner's choice
 * 2026-12-11, after blurred figures looked square); a screen reader says
 * nothing for it.
 */
export const HIDDEN_AMOUNT = '\uE000'

let discreet = false
const listeners = new Set<() => void>()

/** Whether amounts are hidden right now. */
export function isDiscreet(): boolean {
  return discreet
}

/** Turns the mode on or off, for this run of the app only. */
export function applyDiscreet(on: boolean): void {
  if (on === discreet) return
  discreet = on
  for (const listener of listeners) listener()
}

/** Calls `listener` on each change, until the returned function is called. */
export function subscribeDiscreet(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** `text` while the mode is off, `HIDDEN_AMOUNT` while it is on. */
export function maskAmount(text: string): string {
  return discreet ? HIDDEN_AMOUNT : text
}
