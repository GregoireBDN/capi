import type { TradeSide } from '@capi/shared/trades'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** What was invested in the account up to a day, a half panel. */
export function openInvested(accountId: string) {
  haptic.open()
  router.push({ pathname: '/investi', params: { account: accountId } })
}

/**
 * A line of a PEA or a compte-titres, a half panel: a new one, or with
 * `isin` that one, on its figures or straight on its price, on what is
 * bought of it or on what is sold (#1956).
 */
export function openLine(
  accountId: string,
  isin?: string,
  on?: 'price' | TradeSide,
) {
  haptic.open()
  router.push({
    pathname: '/ligne',
    params: {
      account: accountId,
      ...(isin ? { isin } : {}),
      ...(on ? { on } : {}),
    },
  })
}

/** « Liquidités », the money of the account not invested, a half panel. */
export function openCash(accountId: string) {
  haptic.open()
  router.push({ pathname: '/liquidites', params: { account: accountId } })
}

/** A compte-titres' dividends, a half panel: their list, or a new one. */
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
