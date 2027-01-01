/**
 * The account form's rules, for the web and the phone: the types offered,
 * what each starts from, what blocks saving and what is sent. A crypto
 * account's source (exchange, wallet) is the crypto pages' own. Amounts are
 * typed texts read into integer cents, days `YYYY-MM-DD` strings.
 */

import { isValuedByHand } from './account-values'
import { ACCOUNT_TYPE_LABELS } from './accounts'
import { parseAmountToCents } from './amounts'
import type { AccountKind } from './dashboard'
import { previousDay } from './days'

export const NAME_MAX = 100

/** Every account type, in the order of the picker. */
export const ACCOUNT_TYPE_OPTIONS: readonly {
  type: AccountKind
  label: string
  /** Suggested name while the owner hasn't typed one. */
  defaultName: string
}[] = [
  {
    type: 'checking',
    label: ACCOUNT_TYPE_LABELS.checking,
    defaultName: 'Compte courant',
  },
  {
    type: 'savings',
    label: ACCOUNT_TYPE_LABELS.savings,
    defaultName: 'Livret A',
  },
  {
    type: 'meal_voucher',
    label: ACCOUNT_TYPE_LABELS.meal_voucher,
    defaultName: 'Titres-restaurant',
  },
  {
    type: 'gift_card',
    label: ACCOUNT_TYPE_LABELS.gift_card,
    defaultName: 'Carte cadeau',
  },
  {
    type: 'brokerage',
    label: ACCOUNT_TYPE_LABELS.brokerage,
    defaultName: 'PEA',
  },
  {
    type: 'securities',
    label: ACCOUNT_TYPE_LABELS.securities,
    defaultName: 'Compte-titres',
  },
  {
    type: 'life_insurance',
    label: ACCOUNT_TYPE_LABELS.life_insurance,
    defaultName: 'Assurance vie',
  },
  {
    type: 'employee_savings',
    label: ACCOUNT_TYPE_LABELS.employee_savings,
    defaultName: 'Épargne salariale',
  },
  {
    type: 'crypto',
    label: ACCOUNT_TYPE_LABELS.crypto,
    defaultName: 'Crypto',
  },
]

/** How a checking or savings account is followed (#775). */
type Follow = 'imports' | 'balance'

/** Checking and savings: by imports, or by their balance alone (#775). */
export function takesFollow(type: AccountKind): boolean {
  return type === 'checking' || type === 'savings'
}

export function optionOf(type: AccountKind) {
  return ACCOUNT_TYPE_OPTIONS.find((option) => option.type === type)!
}

/**
 * Life insurance and employee savings start from a statement's value; a PEA
 * and a compte-titres from their titles, added from their page (#1955).
 */
export const startsWithValue = isValuedByHand

/**
 * A meal-voucher card starts from the balance its app shows (#298), kept as
 * the balance at the end of yesterday: what is entered from today adds to it.
 */
export function startsWithBalance(type: AccountKind): boolean {
  return type === 'meal_voucher'
}

/** The everyday accounts; the others are investments. */
export const EVERYDAY_ACCOUNT_TYPES: readonly AccountKind[] = [
  'checking',
  'savings',
  'meal_voucher',
  'gift_card',
]

export interface AccountFormErrors {
  name?: string
  institution?: string
  value?: string
  date?: string
  contributions?: string
  expiresOn?: string
}

export interface AccountFormValues {
  type: AccountKind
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

/** Whether the balances are typed by hand, « Solde seul » (#775). */
export const followsBalance = (values: AccountFormValues): boolean =>
  takesFollow(values.type) && values.follow === 'balance'

/**
 * A gift card (#941): created with its amount (`value`, its credit) and an
 * optional last day; its expiry can change later.
 */
export function isGiftCardType(type: AccountKind): boolean {
  return type === 'gift_card'
}

/** A gift card's errors: its amount when created, its last day. */
function giftCardErrors(
  values: AccountFormValues,
  today: string,
  creating: boolean,
): AccountFormErrors {
  const errors: AccountFormErrors = {}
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
function giftCardBody(values: AccountFormValues, creating: boolean) {
  return {
    ...(creating && { balanceCents: parseAmountToCents(values.value)! }),
    expiresOn: values.expiresOn === '' ? null : values.expiresOn,
  }
}

/** The name and institution, for every account. */
function nameErrors(values: AccountFormValues): AccountFormErrors {
  const errors: AccountFormErrors = {}
  const name = values.name.trim()
  if (name === '') errors.name = 'Indiquez un nom'
  else if (name.length > NAME_MAX) errors.name = '100 caractères maximum'
  if (values.institution.trim().length > NAME_MAX)
    errors.institution = '100 caractères maximum'
  return errors
}

/** « Solde seul »'s first balance, optional (#775). */
function balanceOnlyErrors(values: AccountFormValues): AccountFormErrors {
  if (values.value.trim() !== '' && parseAmountToCents(values.value) === null)
    return { value: 'Montant invalide (ex. 1 234,56)' }
  return {}
}

/** A meal-voucher card's starting balance, optional, never negative. */
function startingBalanceErrors(values: AccountFormValues): AccountFormErrors {
  const cents =
    values.value.trim() === '' ? 0 : parseAmountToCents(values.value)
  if (cents === null) return { value: 'Montant invalide (ex. 45,60)' }
  if (cents < 0) return { value: 'Le solde ne peut pas être négatif' }
  return {}
}

/** An investment's first value at a date, and what was invested. */
function startingValueErrors(
  values: AccountFormValues,
  today: string,
): AccountFormErrors {
  const errors: AccountFormErrors = {}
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
  values: AccountFormValues,
  today: string,
  creating: boolean,
): AccountFormErrors {
  if (isGiftCardType(values.type))
    return giftCardErrors(values, today, creating)
  if (!creating) return {}
  if (takesFollow(values.type) && values.follow === 'balance')
    return balanceOnlyErrors(values)
  if (startsWithBalance(values.type)) return startingBalanceErrors(values)
  if (startsWithValue(values.type)) return startingValueErrors(values, today)
  return {}
}

/** The form's errors, a crypto account's source apart: what blocks saving. */
export function validateAccount(
  values: AccountFormValues,
  today: string,
  creating: boolean,
): AccountFormErrors {
  return { ...nameErrors(values), ...typeErrors(values, today, creating) }
}

/** Who issues it: a card's issuer, else a bank or an insurer. */
export function institutionPlaceholder(type: AccountKind): string {
  return type === 'meal_voucher' || isGiftCardType(type)
    ? 'Émetteur'
    : 'Banque, assureur…'
}

/** What creating an account sends (a crypto one adds its source). */
export function createAccountBody(values: AccountFormValues) {
  return {
    name: values.name.trim(),
    type: values.type,
    institution: values.institution.trim() || null,
    // « Solde seul » (#775): its first balance as of today.
    ...(followsBalance(values) && {
      balanceOnly: true,
      ...(values.value.trim() !== '' && {
        balanceCents: parseAmountToCents(values.value)!,
      }),
    }),
    ...(isGiftCardType(values.type) && giftCardBody(values, true)),
  }
}

/** What saving an account sends. */
export function updateAccountBody(
  account: { type: AccountKind; balanceOnly: boolean },
  values: AccountFormValues,
) {
  // A crypto account's exchange or wallet is set when it is created.
  if (account.type === 'crypto') return { name: values.name.trim() }
  return {
    name: values.name.trim(),
    institution: values.institution.trim() || null,
    ...(takesFollow(account.type) &&
      followsBalance(values) !== account.balanceOnly && {
        balanceOnly: followsBalance(values),
      }),
    ...(isGiftCardType(account.type) && giftCardBody(values, false)),
  }
}

/** The form as it opens: the account's own values, or a new one's. */
export function initialAccountValues(
  account:
    | {
        type: AccountKind
        balanceOnly: boolean
        name: string
        institution: string | null
        expiresOn: string | null
      }
    | undefined,
  defaultType: AccountKind,
  today: string,
): AccountFormValues {
  return {
    type: account?.type ?? defaultType,
    follow: account?.balanceOnly ? 'balance' : 'imports',
    name: account?.name ?? optionOf(defaultType).defaultName,
    institution: account?.institution ?? '',
    value: '',
    date: today,
    contributions: '',
    expiresOn: account?.expiresOn ?? '',
  }
}

/**
 * The new account's first value, saved once it is made: an investment's at
 * its date with what was invested, or a meal-voucher card's balance at the
 * end of yesterday (#298). Null when nothing was typed, or for a type that
 * starts otherwise.
 */
export function startSnapshot(
  values: AccountFormValues,
  today: string,
): {
  date: string
  body: { valueCents: number; contributionsCents: number | null; note: null }
} | null {
  const byBalance = startsWithBalance(values.type)
  if (!byBalance && !startsWithValue(values.type)) return null
  if (values.value.trim() === '') return null
  return {
    date: byBalance ? previousDay(today) : values.date,
    body: {
      valueCents: parseAmountToCents(values.value)!,
      contributionsCents:
        byBalance || values.contributions.trim() === ''
          ? null
          : parseAmountToCents(values.contributions),
      note: null,
    },
  }
}

/** What a new account of this type starts with; null: nothing to type. */
export function startLabel(type: AccountKind): string | null {
  if (takesFollow(type) || startsWithBalance(type)) return 'Solde aujourd’hui'
  if (isGiftCardType(type)) return 'Montant'
  if (startsWithValue(type)) return 'Valeur'
  return null
}
