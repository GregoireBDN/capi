import type { AccountDto, AccountType, CreateAccountDto } from '#/api/types.gen'
import {
  cryptoProviderName,
  cryptoSourceBody,
  EMPTY_CRYPTO_SOURCE,
  validateCryptoSource,
} from '#/components/crypto'
import type { CryptoSourceValues, WalletKeyErrors } from '#/components/crypto'
import {
  createAccountBody,
  initialAccountValues,
  optionOf,
  validateAccount,
} from '@capi/shared/account-form'
import type {
  AccountFormErrors,
  AccountFormValues,
} from '@capi/shared/account-form'

/**
 * The account form on the web: the shared rules (`@capi/shared/account-form`)
 * and a new crypto account's source, an exchange or a wallet with its keys.
 */
export interface FormErrors extends AccountFormErrors {
  cryptoKind?: string
  provider?: string
  otherProvider?: string
  walletKeys?: WalletKeyErrors[]
  walletKeysError?: string
}

export interface FormValues extends AccountFormValues, CryptoSourceValues {}

/** A new crypto account is set up from where it is held, not a bank. */
export function picksCryptoProvider(
  values: FormValues,
  creating: boolean,
): boolean {
  return creating && values.type === 'crypto'
}

/** Name proposed until the owner types one: the provider, or the type. */
export function suggestedName(values: FormValues): string {
  if (values.type === 'crypto')
    return cryptoProviderName(values) || optionOf('crypto').defaultName
  return optionOf(values.type).defaultName
}

/** The form's errors: what blocks saving. */
export function validate(
  values: FormValues,
  today: string,
  creating: boolean,
): FormErrors {
  return {
    ...validateAccount(values, today, creating),
    ...(picksCryptoProvider(values, creating) &&
      validateCryptoSource(values, { withSource: true })),
  }
}

/** What creating the account sends. */
export function createBody(values: FormValues): CreateAccountDto {
  if (picksCryptoProvider(values, true))
    return {
      name: values.name.trim(),
      type: 'crypto',
      institution: cryptoProviderName(values) || null,
      ...cryptoSourceBody(values),
    }
  return createAccountBody(values)
}

/** The form as it opens: the account's own values, or a new one's. */
export function initialValues(
  account: AccountDto | undefined,
  defaultType: AccountType,
  today: string,
): FormValues {
  return {
    ...initialAccountValues(account, defaultType, today),
    ...EMPTY_CRYPTO_SOURCE,
  }
}
