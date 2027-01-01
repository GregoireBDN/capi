import { welcomeStillWaits } from '@capi/shared/welcome'
import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

/** A sign-up just ended: the first screen is « Bienvenue », once. */
let next = false

export function welcomeNext() {
  next = true
}

export function takeWelcome(): boolean {
  const now = next
  next = false
  return now
}

/** Those told when the welcome opens, closes or is left for a while. */
const listeners = new Set<() => void>()
const told = () => queueMicrotask(() => listeners.forEach((tell) => tell()))

/** The welcome is on screen, or about to be. */
let open = false

/** Called before the welcome's page is opened, and by the page itself. */
export function welcomeOpens() {
  open = true
  told()
}

/** The welcome's page is gone from the screen. */
export function welcomeCloses() {
  open = false
  told()
}

/**
 * What the welcome keeps while it is left. In memory: the app stays open
 * behind the bank's sheet. A browser build leaves for the bank's page and
 * loads again, so it keeps it in the tab's store.
 */
const LEFT = 'capi.welcome.left'
const BANK = 'capi.welcome.bank'
const kept = new Map<string, string>()
const store = () =>
  Platform.OS === 'web' && typeof sessionStorage !== 'undefined'
    ? sessionStorage
    : null
const keep = (key: string, value: string | null) => {
  told()
  if (value === null) {
    kept.delete(key)
    store()?.removeItem(key)
  } else {
    kept.set(key, value)
    store()?.setItem(key, value)
  }
}
const read = (key: string) => kept.get(key) ?? store()?.getItem(key) ?? null
const waits = () => {
  const left = read(LEFT)
  return welcomeStillWaits(left === null ? null : Number(left), Date.now())
}
const REACHED = 'capi.welcome.reached'

/** What was gone past: the demo (`needs` is next), then the choices. */
export type WelcomeReached = 'needs' | 'worth'

/**
 * Kept while the app is open, so a dropped statement or the example's visit
 * never plays the demo nor asks the choices a second time.
 */
export const welcomeReached = (step: WelcomeReached) => keep(REACHED, step)

export function welcomeReachedAt(): WelcomeReached | null {
  const step = read(REACHED)
  return step === 'needs' || step === 'worth' ? step : null
}

/** A new account just signed up: the welcome from its start. */
export function welcomeStartsAfresh() {
  keep(REACHED, null)
  welcomeNext()
}

let atMonth = false

/**
 * The welcome is left for a statement confirmed elsewhere (the owner,
 * 2026-12-27: « j'ai importé via la banque et je suis sorti »): the bank's
 * page, or a preview with something to decide. What follows then comes
 * back to it.
 */
export function welcomeWaits() {
  keep(LEFT, String(Date.now()))
}

/**
 * Asked once the bank has answered: true when the welcome waits, which then
 * opens again on « Tes comptes », the accounts found at that bank (the
 * owner, 2026-12-27: no « which account? » panel, no account made unseen).
 */
export function welcomeBank(connectionId: string): boolean {
  const waited = waits()
  keep(LEFT, null)
  if (waited) keep(BANK, connectionId)
  return waited
}

/** The bank whose accounts the welcome shows, asked once. */
export function takeWelcomeBank(): string | null {
  const id = read(BANK)
  keep(BANK, null)
  return id
}

/**
 * Asked by the statement's page once it is done: true when the welcome
 * waits, which then opens again, on « Ton mois » when the statement was
 * `confirmed`, on the accounts when it was dropped.
 */
export function welcomeBack(confirmed: boolean): boolean {
  const waited = waits()
  keep(LEFT, null)
  if (waited) atMonth = confirmed
  return waited
}

/** Whether the welcome opens on « Ton mois », asked once. */
export function takeWelcomeAtMonth(): boolean {
  const now = atMonth
  atMonth = false
  return now
}

/**
 * Whether the welcome is on screen or waits to come back: nothing else is
 * offered over it or on the way to it (the recovery key, #1568).
 */
export function useWelcomeInTheWay(): boolean {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell)
      return () => listeners.delete(tell)
    },
    () => open || waits(),
  )
}
