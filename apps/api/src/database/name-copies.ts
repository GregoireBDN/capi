import {
  currentTextKeys,
  encryptUserText,
  type TextKeys,
  userTextEncryptionOn,
} from '#/common/encryption/user-text'
import { encryptedColumnName } from '#/database/schema/encrypted'

/**
 * The name as the bank label and merchant of the rows a job writes for it
 * (a subscription's expected charges, #661; a contact's monthly debts,
 * #1027), under the user's key for those columns of `transactions`, when the name is written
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
