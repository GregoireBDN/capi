import { FileTextIcon, PencilLineIcon } from 'lucide-react'
import type { AccountType } from '#/api/types.gen'
import { cryptoProviderName } from '#/components/crypto'
import type { CryptoSourceValues, WalletKeyErrors } from '#/components/crypto'
import { ACCOUNT_TYPE_LABELS } from '#/components/shared'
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
