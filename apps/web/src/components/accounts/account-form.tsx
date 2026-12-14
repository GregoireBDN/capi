import { FileTextIcon, PencilLineIcon } from 'lucide-react'
import type {
  AccountDto,
  AccountType,
  CreateAccountDto,
  UpdateAccountDto,
} from '#/api/types.gen'
import {
  cryptoProviderName,
  cryptoSourceBody,
  validateCryptoSource,
} from '#/components/crypto'
import type { CryptoSourceValues, WalletKeyErrors } from '#/components/crypto'
import { ACCOUNT_TYPE_LABELS } from '#/components/shared'
import { parseAmountToCents } from '#/components/amount'
import { isInvestmentType } from './labels'

export const NAME_MAX = 100

/** Every account type, in the order of the picker, with what feeds it. */
export const ACCOUNT_TYPE_OPTIONS: readonly {
  type: AccountType
  label: string
  /** Suggested name while the owner hasn't typed one. */
  defaultName: string
  hint: string
}[] = [
  {
    type: 'checking',
    label: ACCOUNT_TYPE_LABELS.checking,
    defaultName: 'Compte courant',
    hint: 'Le compte de tous les jours.',
  },
  {
    type: 'savings',
    label: ACCOUNT_TYPE_LABELS.savings,
    defaultName: 'Livret A',
    hint: 'Livret A, LDDS, livret jeune…',
  },
  {
    type: 'meal_voucher',
    label: ACCOUNT_TYPE_LABELS.meal_voucher,
    defaultName: 'Titres-restaurant',
    hint: 'Carte titres-restaurant : crédits et paiements saisis à la main.',
  },
  {
    type: 'gift_card',
    label: ACCOUNT_TYPE_LABELS.gift_card,
    defaultName: 'Carte cadeau',
    hint: 'Carte cadeau ou bon d’achat : dépensée, puis fermée.',
  },
  {
    type: 'brokerage',
    label: ACCOUNT_TYPE_LABELS.brokerage,
    defaultName: 'PEA',
    hint: 'Suivi par sa valeur à une date, d’après vos relevés.',
  },
  {
    type: 'securities',
    label: ACCOUNT_TYPE_LABELS.securities,
    defaultName: 'Compte-titres',
    hint: 'Compte-titres ordinaire : sa valeur à une date, ou ses lignes.',
  },
  {
    type: 'life_insurance',
    label: ACCOUNT_TYPE_LABELS.life_insurance,
    defaultName: 'Assurance vie',
    hint: 'Suivi par sa valeur à une date, d’après vos relevés.',
  },
  {
    type: 'employee_savings',
    label: ACCOUNT_TYPE_LABELS.employee_savings,
    defaultName: 'Épargne salariale',
    hint: 'PEE, PERCO… suivi par sa valeur à une date.',
  },
  {
    type: 'crypto',
    label: ACCOUNT_TYPE_LABELS.crypto,
    defaultName: 'Crypto',
    hint: 'Un compte par plateforme ou par wallet.',
  },
]

/** How a checking or savings account is followed (#775). */
export type Follow = 'imports' | 'balance'

export const FOLLOW_OPTIONS = [
  { value: 'imports', label: 'Relevés', icon: <FileTextIcon /> },
  { value: 'balance', label: 'Solde seul', icon: <PencilLineIcon /> },
] as const

/** Checking and savings: by imports, or by their balance alone (#775). */
export function takesFollow(type: AccountType): boolean {
  return type === 'checking' || type === 'savings'
}

export function optionOf(type: AccountType) {
  return ACCOUNT_TYPE_OPTIONS.find((option) => option.type === type)!
}

/** Investment accounts other than crypto start from a statement value. */
export function startsWithValue(type: AccountType): boolean {
  return isInvestmentType(type) && type !== 'crypto'
}

/**
 * A meal-voucher card starts from the balance its app shows (#298), kept as
 * the balance at the end of yesterday: what is entered from today adds to it.
 */
export function startsWithBalance(type: AccountType): boolean {
  return type === 'meal_voucher'
}

export interface FormErrors {
  name?: string
  institution?: string
  cryptoKind?: string
  provider?: string
  otherProvider?: string
  walletKeys?: WalletKeyErrors[]
  walletKeysError?: string
  value?: string
  date?: string
  contributions?: string
  expiresOn?: string
}

export interface FormValues extends CryptoSourceValues {
  type: AccountType
  /** Checking and savings: imports, or « Solde seul » (#775). */
  follow: Follow
  name: string
  institution: string
  value: string
  date: string
  contributions: string
  /** A gift card's last day (#941), `YYYY-MM-DD` or empty. */
  expiresOn: string
}

/**
 * A gift card (#941): created with its amount (`value`, its credit) and an
 * optional last day; its expiry can change later.
 */
export function isGiftCardType(type: AccountType): boolean {
  return type === 'gift_card'
}

/** A gift card's errors: its amount when created, its last day. */
export function giftCardErrors(
  values: FormValues,
  today: string,
  creating: boolean,
): FormErrors {
  const errors: FormErrors = {}
  if (creating) {
    const cents = parseAmountToCents(values.value)
    if (values.value.trim() === '' || cents === null || cents <= 0)
      errors.value = 'Indiquez son montant'
  }
  if (values.expiresOn !== '' && values.expiresOn < today)
    errors.expiresOn = 'La date est passée'
  return errors
}

/** What a gift card sends: its amount when created, its last day. */
export function giftCardBody(values: FormValues, creating: boolean) {
  return {
    ...(creating && { balanceCents: parseAmountToCents(values.value)! }),
    expiresOn: values.expiresOn === '' ? null : values.expiresOn,
  }
}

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

/** The name and institution, for every account. */
function nameErrors(values: FormValues): FormErrors {
  const errors: FormErrors = {}
  const name = values.name.trim()
  if (name === '') errors.name = 'Indiquez un nom'
  else if (name.length > NAME_MAX) errors.name = '100 caractères maximum'
  if (values.institution.trim().length > NAME_MAX)
    errors.institution = '100 caractères maximum'
  return errors
}

/** « Solde seul »'s first balance, optional (#775). */
function balanceOnlyErrors(values: FormValues): FormErrors {
  if (values.value.trim() !== '' && parseAmountToCents(values.value) === null)
    return { value: 'Montant invalide (ex. 1 234,56)' }
  return {}
}

/** A meal-voucher card's starting balance, optional, never negative. */
function startingBalanceErrors(values: FormValues): FormErrors {
  const cents =
    values.value.trim() === '' ? 0 : parseAmountToCents(values.value)
  if (cents === null) return { value: 'Montant invalide (ex. 45,60)' }
  if (cents < 0) return { value: 'Le solde ne peut pas être négatif' }
  return {}
}

/** An investment's first value at a date, and what was invested. */
function startingValueErrors(values: FormValues, today: string): FormErrors {
  const errors: FormErrors = {}
  if (values.value.trim() !== '') {
    const cents = parseAmountToCents(values.value)
    if (cents === null) errors.value = 'Montant invalide (ex. 12 345,67)'
    else if (cents < 0) errors.value = 'La valeur ne peut pas être négative'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date))
      errors.date = 'Indiquez une date'
    else if (values.date > today)
      errors.date = 'La date ne peut pas être dans le futur'
  }
  if (
    values.contributions.trim() !== '' &&
    parseAmountToCents(values.contributions) === null
  )
    errors.contributions = 'Montant invalide (ex. 10 000)'
  return errors
}

/** The type's own fields: what each kind of account starts from. */
function typeErrors(
  values: FormValues,
  today: string,
  creating: boolean,
): FormErrors {
  if (isGiftCardType(values.type))
    return giftCardErrors(values, today, creating)
  if (!creating) return {}
  if (takesFollow(values.type) && values.follow === 'balance')
    return balanceOnlyErrors(values)
  if (startsWithBalance(values.type)) return startingBalanceErrors(values)
  if (startsWithValue(values.type)) return startingValueErrors(values, today)
  return {}
}

/** The form's errors: what blocks saving. */
export function validate(
  values: FormValues,
  today: string,
  creating: boolean,
): FormErrors {
  return {
    ...nameErrors(values),
    ...(picksCryptoProvider(values, creating) &&
      validateCryptoSource(values, { withSource: true })),
    ...typeErrors(values, today, creating),
  }
}

/** Who issues it: a card's issuer, else a bank or an insurer. */
export function institutionPlaceholder(type: AccountType): string {
  return type === 'meal_voucher' || isGiftCardType(type)
    ? 'Émetteur de la carte'
    : 'Banque, assureur…'
}

/** What creating the account sends. */
export function createBody(
  values: FormValues,
  followsBalance: boolean,
): CreateAccountDto {
  if (picksCryptoProvider(values, true))
    return {
      name: values.name.trim(),
      type: 'crypto',
      institution: cryptoProviderName(values) || null,
      ...cryptoSourceBody(values),
    }
  return {
    name: values.name.trim(),
    type: values.type,
    institution: values.institution.trim() || null,
    // « Solde seul » (#775): its first balance as of today.
    ...(followsBalance && {
      balanceOnly: true,
      ...(values.value.trim() !== '' && {
        balanceCents: parseAmountToCents(values.value)!,
      }),
    }),
    ...(isGiftCardType(values.type) && giftCardBody(values, true)),
  }
}

/** What saving an account sends. */
export function updateBody(
  account: AccountDto,
  values: FormValues,
  followsBalance: boolean,
): UpdateAccountDto {
  // A crypto account's exchange or wallet is set when it is created.
  if (account.type === 'crypto') return { name: values.name.trim() }
  return {
    name: values.name.trim(),
    institution: values.institution.trim() || null,
    ...(takesFollow(account.type) &&
      followsBalance !== account.balanceOnly && {
        balanceOnly: followsBalance,
      }),
    ...(isGiftCardType(account.type) && giftCardBody(values, false)),
  }
}
