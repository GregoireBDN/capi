import type { AccountDto, AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_LABELS } from '#/components/shared'
import { formatCalendarDate } from '@capi/shared/money'
import { useAccountTypeShown } from '#/lib/modules'

/**
 * Checking and savings accounts are fed by imports, the meal-voucher card by
 * hand (all three by transactions); the rest by snapshots.
 */
export function isInvestmentType(type: AccountType): boolean {
  return (
    type !== 'checking' &&
    type !== 'savings' &&
    type !== 'meal_voucher' &&
    type !== 'gift_card'
  )
}

/** `il y a 92 jours`, `hier`, `aujourd’hui`. */
export function formatAge(days: number): string {
  if (days <= 0) return 'aujourd’hui'
  if (days === 1) return 'hier'
  return `il y a ${days} jours`
}

/** `Valeur du 5 août 2026, il y a 92 jours`. */
export function valueAgeText(date: string, days: number): string {
  return `Valeur du ${formatCalendarDate(date)}, ${formatAge(days)}`
}

/** What a crypto account is, by where its holdings come from. */
const CRYPTO_KIND_LABELS = {
  exchange: 'Plateforme crypto',
  wallet: 'Wallet crypto',
  manual: 'Compte crypto',
} as const

/**
 * The kind of an account, the last step of its page's breadcrumb (#404,
 * the owner's choice on #408: « Comptes › Assurance vie », its own name
 * being the title): its type, a crypto account's source (« Plateforme
 * crypto », « Wallet crypto »), « Crypto » alone saying too little.
 */
export function accountKindLabel(
  account: Pick<AccountDto, 'type' | 'cryptoSource'>,
): string {
  if (account.type === 'crypto' && account.cryptoSource) {
    return CRYPTO_KIND_LABELS[account.cryptoSource]
  }
  return ACCOUNT_TYPE_LABELS[account.type]
}

/** The investment types valued by hand, in the order of the picker. */
const INVESTMENT_TYPES = [
  { type: 'brokerage', label: 'PEA', defaultName: 'PEA' },
  { type: 'securities', label: 'Compte-titres', defaultName: 'Compte-titres' },
  {
    type: 'life_insurance',
    label: 'Assurance vie',
    defaultName: 'Assurance vie',
  },
  {
    type: 'employee_savings',
    label: 'Épargne salariale',
    defaultName: 'Épargne salariale',
  },
] as const

export type InvestmentType = (typeof INVESTMENT_TYPES)[number]['type']

/** The investment types offered: those of a module off leave (#983). */
export function useInvestmentTypes() {
  const shown = useAccountTypeShown()
  return INVESTMENT_TYPES.filter(({ type }) => shown(type))
}

export function defaultNameOf(type: InvestmentType): string {
  return INVESTMENT_TYPES.find((option) => option.type === type)!.defaultName
}
