import { eq, or, type SQL } from 'drizzle-orm'
import {
  currentTextKeys,
  encryptUserText,
  textIndexFor,
  type TextKeys,
  userTextEncryptionOn,
} from '#/common/encryption/user-text'
import { encryptedColumnName } from '#/database/schema/encrypted'
import { recurringItemsTable } from './recurring.schema'

/**
 * A subscription's merchant and name under the user's key (#839). The
 * merchant is found through its keyed hash (`merchant_key_index`), never
 * compared in SQL; the name carries copies for the expected charges (#661),
 * whose job runs without the key.
 */

const MERCHANT_KEY_COLUMN = encryptedColumnName(
  'recurring_items',
  'merchant_key',
)

/** The merchant key and its keyed hash, to write together. */
export function merchantKeyColumns(merchantKey: string) {
  return {
    merchantKey,
    merchantKeyIndex: textIndexFor(MERCHANT_KEY_COLUMN, merchantKey),
  }
}

/** Items of this merchant key: by its keyed hash, or the clear key. */
export function merchantKeyIs(merchantKey: string): SQL {
  const clear = eq(recurringItemsTable.merchantKey, merchantKey)
  const index = textIndexFor(MERCHANT_KEY_COLUMN, merchantKey)
  return index
    ? or(eq(recurringItemsTable.merchantKeyIndex, index), clear)!
    : clear
}

/**
 * The name as an expected charge's bank label and merchant, under the
 * user's key for those columns of `transactions`, when the name is written
 * under it (the same condition as `storeText`); else null, and the job
 * reads the clear name.
 */
export function expectedNameCopies(
  name: string,
  keys: TextKeys | undefined = currentTextKeys(),
): { expectedRawLabel: string | null; expectedMerchant: string | null } {
  if (!keys?.textKey || !(keys.encrypted || userTextEncryptionOn())) {
    return { expectedRawLabel: null, expectedMerchant: null }
  }
  const copy = (column: string) =>
    encryptUserText(
      keys.textKey!,
      keys.userId,
      encryptedColumnName('transactions', column),
      name,
    )
  return {
    expectedRawLabel: copy('raw_label'),
    expectedMerchant: copy('merchant'),
  }
}

/** A name to write, with its copies. */
export function nameColumns(name: string) {
  return { name, ...expectedNameCopies(name) }
}

/** Sorts by name then id, as the screens list items (names are encrypted). */
export function byName<T extends { name: string; id: string }>(
  a: T,
  b: T,
): number {
  return a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id)
}
