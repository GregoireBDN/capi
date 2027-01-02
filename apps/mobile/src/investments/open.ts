import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** What was invested in the account up to a day, a half panel. */
export function openInvested(accountId: string) {
  haptic.open()
  router.push({ pathname: '/investi', params: { account: accountId } })
}

/**
 * A title of a PEA or a compte-titres, a half panel: a new one, or with
 * `isin` that one, its value and what can be done with it (#1956).
 */
export function openLine(accountId: string, isin?: string) {
  haptic.open()
  router.push({
    pathname: '/ligne',
    params: isin ? { account: accountId, isin } : { account: accountId },
  })
}

/** Today's price of every title typed by hand, a half panel (#1990). */
export function openPrices(accountId: string) {
  haptic.open()
  router.push({ pathname: '/prix', params: { account: accountId } })
}

/** « Liquidités », the money of the account not invested, a half panel. */
export function openCash(accountId: string) {
  haptic.open()
  router.push({ pathname: '/liquidites', params: { account: accountId } })
}

/** A dividend found on a title held (#1658), to confirm, a half panel. */
export function openFoundDividend(found: {
  accountId: string
  announcedId: string
}) {
  haptic.open()
  router.push({
    pathname: '/dividendes',
    params: { account: found.accountId, trouve: found.announcedId },
  })
}

/** A PEA's or a compte-titres' dividends, a half panel: their list, or a new one. */
export function openDividends(accountId: string, add = false) {
  haptic.open()
  router.push({
    pathname: '/dividendes',
    params: add ? { account: accountId, ajout: '1' } : { account: accountId },
  })
}

/** The bank transfers linked to the account, a half panel. */
export function openLinkedTransfers(accountId: string) {
  haptic.open()
  router.push({ pathname: '/virements-lies', params: { account: accountId } })
}
