import { welcomeStillWaits } from '@capi/shared/welcome'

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

/** When the welcome was left for a statement confirmed elsewhere. */
let left: number | null = null
let atMonth = false

/**
 * The welcome is left for a statement confirmed elsewhere (the owner,
 * 2026-12-27: « j'ai importé via la banque et je suis sorti »): the bank's
 * panel, or a preview with something to decide. The statement's page then
 * comes back to it.
 */
export function welcomeWaits() {
  left = Date.now()
}

/** Whether the welcome waits for a statement, without ending the wait. */
export const welcomeIsLeft = (): boolean => welcomeStillWaits(left, Date.now())

/**
 * Asked by the statement's page once it is done: true when the welcome
 * waits, which then opens again, on « Ton mois » when the statement was
 * `confirmed`, on its first screen when it was dropped.
 */
export function welcomeBack(confirmed: boolean): boolean {
  const waits = welcomeStillWaits(left, Date.now())
  left = null
  if (waits) atMonth = confirmed
  return waits
}

/** Whether the welcome opens on « Ton mois », asked once. */
export function takeWelcomeAtMonth(): boolean {
  const now = atMonth
  atMonth = false
  return now
}
