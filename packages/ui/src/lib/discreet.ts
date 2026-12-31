import {
  applyDiscreet,
  isDiscreet,
  subscribeDiscreet,
} from '@capi/shared/discreet'
import { useSyncExternalStore } from 'react'
import { addHiddenAmountFace } from './hidden-amount-face'

export { HIDDEN_AMOUNT, isDiscreet, maskAmount } from '@capi/shared/discreet'

/**
 * « Mode discret » (#888): one eye that hides every amount on screen, for
 * opening Capi in public or showing it to someone.
 *
 * Remembered on this device only (`localStorage`), never sent to the server;
 * off by default. Every money formatter (`@capi/shared/money`, the charts'
 * `chart/format.ts`, a few local ones) prints `HIDDEN_AMOUNT` instead, always
 * the same length so it tells nothing. Whether it is on lives in
 * `@capi/shared/discreet`, which the formatters read.
 *
 * Before hydration the inline script `DISCREET_INIT_SCRIPT` (web) marks
 * `<html data-discreet>`, and the shell stays invisible until the app has
 * redrawn it hidden (`data-discreet-ready`, set by `routes/_app.tsx`,
 * `globals.css`): the server's HTML, which cannot know the device's choice,
 * is never seen in clear.
 */

addHiddenAmountFace()

/** The `localStorage` key, also read by the web's inline script. */
export const DISCREET_STORAGE_KEY = 'capi.discreet'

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
  applyDiscreet(on)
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

/** The mode, re-rendering on change; always off on the server. */
export function useDiscreet(): boolean {
  return useSyncExternalStore(subscribeDiscreet, isDiscreet, () => false)
}
