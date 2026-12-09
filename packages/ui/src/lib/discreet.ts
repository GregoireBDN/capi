import { useSyncExternalStore } from 'react'

/**
 * « Mode discret » (#888): one eye that hides every amount on screen, for
 * opening Capi in public or showing it to someone.
 *
 * Remembered on this device only (`localStorage`), never sent to the server;
 * off by default. Every money formatter (`apps/web/src/lib/money.ts`, the
 * charts' `chart/format.ts`, a few local ones) prints `HIDDEN_AMOUNT` instead,
 * always the same length so it tells nothing.
 *
 * Before hydration the inline script `DISCREET_INIT_SCRIPT` (web) marks
 * `<html data-discreet>`, and the shell stays invisible until the app has
 * redrawn it hidden (`data-discreet-ready`, set by `routes/_app.tsx`,
 * `globals.css`): the server's HTML, which cannot know the device's choice,
 * is never seen in clear.
 */

/** The `localStorage` key, also read by the web's inline script. */
export const DISCREET_STORAGE_KEY = 'capi.discreet'

/**
 * What an amount reads while the mode is on: one small pill of clear glass,
 * like the tab bar's (a faint fill, a white rim and highlight, no colour of
 * its own), always the same length, without « € » (the owner asked for
 * Apple-like liquid glass, « pas trop visible », 2026-12-09). U+E000 is drawn
 * by the colour font of `globals.css` (`fonts/capi-hidden-amount.woff2`,
 * `scripts/hidden-amount-font.py`); a screen reader says nothing for it.
 */
export const HIDDEN_AMOUNT = '\uE000'

let discreet = false
const listeners = new Set<() => void>()

/** Whether amounts are hidden right now. */
export function isDiscreet(): boolean {
  return discreet
}

function mark(on: boolean) {
  if (typeof document === 'undefined') return
  document.documentElement.toggleAttribute('data-discreet', on)
}

/** Turns the mode on or off and remembers it on this device. */
export function setDiscreet(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(DISCREET_STORAGE_KEY, '1')
    else window.localStorage.removeItem(DISCREET_STORAGE_KEY)
  } catch {
    // Private browsing without storage: the mode lasts for this page.
  }
  apply(on)
}

function apply(on: boolean) {
  mark(on)
  if (on === discreet) return
  discreet = on
  for (const listener of listeners) listener()
}

/** Reads the device's choice once the app runs in the browser. */
export function loadDiscreet(): void {
  let on = false
  try {
    on = window.localStorage.getItem(DISCREET_STORAGE_KEY) === '1'
  } catch {
    on = false
  }
  apply(on)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The mode, re-rendering on change; always off on the server. */
export function useDiscreet(): boolean {
  return useSyncExternalStore(subscribe, isDiscreet, () => false)
}

/** `text` while the mode is off, `HIDDEN_AMOUNT` while it is on. */
export function maskAmount(text: string): string {
  return discreet ? HIDDEN_AMOUNT : text
}
