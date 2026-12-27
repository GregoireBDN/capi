import { welcomeStillWaits } from '@capi/shared/welcome'

const LEFT = 'capi.welcome.left'
const AT_MONTH = 'capi.welcome.month'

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

/** Whether the welcome waits for a statement, without ending the wait. */
export function welcomeIsLeft(): boolean {
  const left = store()?.getItem(LEFT) ?? null
  return welcomeStillWaits(left === null ? null : Number(left), Date.now())
}

/**
 * Asked by the statement's page once it is done: true when the welcome
 * waits, which then opens again, on « Ton mois » when the statement was
 * `confirmed`, on its first screen when it was dropped.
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
