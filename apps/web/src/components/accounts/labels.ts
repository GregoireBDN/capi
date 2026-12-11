import {
  BitcoinIcon,
  BriefcaseIcon,
  ChartCandlestickIcon,
  ChartLineIcon,
  PiggyBankIcon,
  UmbrellaIcon,
  UtensilsIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AccountDto, AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_LABELS } from '#/components/dashboard'
import { formatCalendarDate } from '#/lib/money'

/**
 * Checking and savings accounts are fed by imports, the meal-voucher card by
 * hand (all three by transactions); the rest by snapshots.
 */
export function isInvestmentType(type: AccountType): boolean {
  return type !== 'checking' && type !== 'savings' && type !== 'meal_voucher'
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

/**
 * Round badge of each account type in the account lists: an icon on a tint
 * of a theme colour (light and dark come from the chart tokens).
 */
export const ACCOUNT_TYPE_ICONS: Record<
  AccountType,
  {
    icon: LucideIcon
    className: string
    /** The same colour as a CSS value (a filter set on it is tinted, #406). */
    color: string
  }
> = {
  checking: {
    icon: WalletIcon,
    className: 'bg-chart-1/15 text-chart-1',
    color: 'var(--chart-1)',
  },
  savings: {
    icon: PiggyBankIcon,
    className: 'bg-chart-3/15 text-chart-3',
    color: 'var(--chart-3)',
  },
  brokerage: {
    icon: ChartCandlestickIcon,
    className: 'bg-chart-7/15 text-chart-7',
    color: 'var(--chart-7)',
  },
  securities: {
    icon: ChartLineIcon,
    className: 'bg-chart-8/15 text-chart-8',
    color: 'var(--chart-8)',
  },
  life_insurance: {
    icon: UmbrellaIcon,
    className: 'bg-chart-5/15 text-chart-5',
    color: 'var(--chart-5)',
  },
  employee_savings: {
    icon: BriefcaseIcon,
    className: 'bg-chart-4/15 text-chart-4',
    color: 'var(--chart-4)',
  },
  crypto: {
    icon: BitcoinIcon,
    className: 'bg-chart-2/15 text-chart-2',
    color: 'var(--chart-2)',
  },
  meal_voucher: {
    icon: UtensilsIcon,
    className: 'bg-chart-6/15 text-chart-6',
    color: 'var(--chart-6)',
  },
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
export const INVESTMENT_TYPES = [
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

export function defaultNameOf(type: InvestmentType): string {
  return INVESTMENT_TYPES.find((option) => option.type === type)!.defaultName
}
