import { welcomeStillWaits } from '@capi/shared/welcome'

const LEFT = 'capi.welcome.left'
const AT_MONTH = 'capi.welcome.month'
const BANK = 'capi.welcome.bank'

/** The tab's own store: it outlives the trip to the bank's site. */
const store = () => (typeof window === 'undefined' ? null : sessionStorage)

/**
 * The welcome is left for a statement confirmed elsewhere (the owner,
 * 2026-12-27: « j'ai importé via la banque et je suis sorti »): the bank's
 * pages, or a preview with something to decide. It is kept that the
 * welcome waits, so the statement's page comes back to it.
 */
export function welcomeWaits() {
  store()?.setItem(LEFT, String(Date.now()))
}

const waits = (): boolean => {
  const left = store()?.getItem(LEFT) ?? null
  return welcomeStillWaits(left === null ? null : Number(left), Date.now())
}

/**
 * Whether the welcome was left and still waits to come back: nothing is
 * shown over the pages in between (the admin's messages, #1850).
 */
export const welcomeStillAway = (): boolean => waits()

/**
 * Asked once the bank has answered: true when the welcome waits, which then
 * opens again on « Tes comptes », the accounts found at that bank (the
 * owner, 2026-12-27: no « which account? » panel, no account made unseen).
 */
export function welcomeBank(connectionId: string): boolean {
  const waited = waits()
  store()?.removeItem(LEFT)
  if (waited) store()?.setItem(BANK, connectionId)
  return waited
}

/** The bank whose accounts the welcome shows, asked once. */
export function takeWelcomeBank(): string | null {
  const id = store()?.getItem(BANK) ?? null
  store()?.removeItem(BANK)
  return id
}

/**
 * Asked by the statement's page once it is done: true when the welcome
 * waits, which then opens again, on « Ton mois » when the statement was
 * `confirmed`, on the accounts when it was dropped.
 */
export function welcomeBack(confirmed: boolean): boolean {
  const left = store()?.getItem(LEFT) ?? null
  store()?.removeItem(LEFT)
  if (!welcomeStillWaits(left === null ? null : Number(left), Date.now())) {
    return false
  }
  if (confirmed) store()?.setItem(AT_MONTH, '1')
  return true
}

/** Whether the welcome opens on « Ton mois », asked once. */
export function takeWelcomeAtMonth(): boolean {
  const at = store()?.getItem(AT_MONTH) === '1'
  store()?.removeItem(AT_MONTH)
  return at
}

const REACHED = 'capi.welcome.reached'

/** What was gone past: the demo (`needs` is next), then the choices. */
export type WelcomeReached = 'needs' | 'worth'

/**
 * Kept for the tab, so a page loaded again, a dropped statement or the
 * example's visit never plays the demo nor asks the choices a second time.
 */
export function welcomeReached(step: WelcomeReached) {
  store()?.setItem(REACHED, step)
}

export function welcomeReachedAt(): WelcomeReached | null {
  const step = store()?.getItem(REACHED)
  return step === 'needs' || step === 'worth' ? step : null
}

/** A new account in the same tab: the welcome from its start. */
export function welcomeStartsAfresh() {
  store()?.removeItem(REACHED)
}

const AFTER_EMAIL = 'capi.welcome.after-email'
const HOUR_MS = 60 * 60 * 1000

/**
 * A new account whose address is not checked yet (#1693): the welcome waits
 * for it, one hour. In the browser's store, not the tab's: the email's link
 * opens in another one.
 */
export function welcomeAfterEmail() {
  localStorage.setItem(AFTER_EMAIL, String(Date.now()))
}

/**
 * Once the address is checked: whether the welcome comes next. Not spent by
 * the answer: the tab that waited and the one the email opened both ask, and
 * the one still on the screen may come second.
 */
export function welcomeFollowsEmail(): boolean {
  const since = Number(localStorage.getItem(AFTER_EMAIL) ?? 0)
  const follows = Date.now() - since < HOUR_MS
  if (!follows) localStorage.removeItem(AFTER_EMAIL)
  return follows
}
