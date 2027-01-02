import { router } from 'expo-router'
import type { EntryKind } from '@capi/shared/manual-entry'
import { ALL_MONTHS } from '@capi/shared/transaction-search'
import { haptic } from '#/lib/haptics'

/** The add panel on this account: a payment, a credit, a transfer. */
export function addOn(
  accountId: string,
  kind: EntryKind = 'expense',
  categoryId?: string,
) {
  haptic.open()
  router.push({
    pathname: '/ajouter',
    params: categoryId ? { accountId, kind, categoryId } : { accountId, kind },
  })
}

/**
 * Opérations filtered on the account: the month Opérations opens on, or
 * every date for an account entered by hand, whose rows are few.
 */
export function openOperations(accountId: string, everyDate = false) {
  haptic.open()
  router.push({
    pathname: '/transactions',
    params: everyDate
      ? { account: accountId, month: ALL_MONTHS }
      : { account: accountId },
  })
}

/** The account's page of Relevés: its months, its imports, a statement to add. */
export function openImports(accountId: string) {
  haptic.open()
  router.push({
    pathname: '/import/account/[accountId]',
    params: { accountId },
  })
}

/** The half panel of a savings account's rate (#2001). */
export function openRate(accountId: string) {
  haptic.open()
  router.push({ pathname: '/taux', params: { account: accountId } })
}

/**
 * The values' half panel on an account: a new value or balance, the one of
 * `date` to correct, or with `list` its history first.
 */
export function openValue(
  accountId: string,
  on: { date?: string; list?: boolean } = {},
) {
  haptic.open()
  router.push({
    pathname: '/solde',
    params: {
      account: accountId,
      ...(on.date ? { date: on.date } : {}),
      ...(on.list ? { liste: '1' } : {}),
    },
  })
}
