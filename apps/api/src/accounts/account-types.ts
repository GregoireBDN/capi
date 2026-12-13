import {
  BANK_ACCOUNT_TYPES,
  INVESTED_BASE_ACCOUNT_TYPES,
  type SelectAccount,
  TRANSACTIONAL_ACCOUNT_TYPES,
} from '#/database/schema'

export const INVESTED_BASE: readonly string[] = INVESTED_BASE_ACCOUNT_TYPES

export function isTransactionalAccount(account: Pick<SelectAccount, 'type'>) {
  return (TRANSACTIONAL_ACCOUNT_TYPES as readonly string[]).includes(
    account.type,
  )
}

/** Checking and savings (not a meal-voucher card). */
export function isBankAccount(account: Pick<SelectAccount, 'type'>) {
  return (BANK_ACCOUNT_TYPES as readonly string[]).includes(account.type)
}

/**
 * A bank account fed by statement imports: not one followed by its balance
 * alone (« Solde seul », #775). Only these take an import, are checked for
 * imports up to date and are projected by the forecast.
 */
export function isImportedAccount(
  account: Pick<SelectAccount, 'type' | 'balanceOnly'>,
) {
  return isBankAccount(account) && !account.balanceOnly
}
