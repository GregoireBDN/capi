/**
 * « Tu as » of the welcome (#1910, the owner's « Le total qui grandit » and
 * « Huit lignes fines », 2027-01-01): what the accounts add up to, its bar
 * in three families, and one line for each kind that can be added. Integer
 * cents, from the accounts' own balances; nothing here is stored.
 */

import type { AccountKind } from './dashboard'
import { WELCOME_ACCOUNT_KINDS, WELCOME_KIND_NAMES } from './welcome'
import type { WelcomeAccountKind } from './welcome'

/** What these rules read of an account. */
export interface WorthAccount {
  type: AccountKind
  balanceCents: number | null
}

export type WorthFamily = 'accounts' | 'savings' | 'investments'

const FAMILY: Record<AccountKind, WorthFamily> = {
  checking: 'accounts',
  meal_voucher: 'accounts',
  gift_card: 'accounts',
  savings: 'savings',
  employee_savings: 'savings',
  brokerage: 'investments',
  securities: 'investments',
  life_insurance: 'investments',
  crypto: 'investments',
}

const FAMILY_NAMES: readonly (readonly [WorthFamily, string])[] = [
  ['accounts', 'Comptes'],
  ['savings', 'Épargne'],
  ['investments', 'Placements'],
]

const sum = (accounts: readonly WorthAccount[]) =>
  accounts.reduce((total, account) => total + (account.balanceCents ?? 0), 0)

/** What the accounts add up to. */
export const worthTotal = sum

/** The bar's parts; a family with nothing, or below zero, has none. */
export function worthParts(
  accounts: readonly WorthAccount[],
): { key: WorthFamily; label: string; value: number }[] {
  return FAMILY_NAMES.map(([key, label]) => ({
    key,
    label,
    value: sum(accounts.filter(({ type }) => FAMILY[type] === key)),
  })).filter(({ value }) => value > 0)
}

/** One line under the total: a kind, and what is already there. */
export interface WorthLine {
  kind: WelcomeAccountKind
  label: string
  /** An account of that kind is there. */
  added: boolean
  /** What it holds; null without one, or while its value is unknown. */
  cents: number | null
}

/**
 * The kinds one a line. The first checking account is the one the welcome
 * started with: it is in the total, and its line is for another.
 */
export function worthLines(accounts: readonly WorthAccount[]): WorthLine[] {
  return WELCOME_ACCOUNT_KINDS.map((kind) => {
    const all = accounts.filter(({ type }) => type === kind)
    const own = kind === 'checking' ? all.slice(1) : all
    return {
      kind,
      label:
        kind === 'checking' ? 'Autre compte courant' : WELCOME_KIND_NAMES[kind],
      added: own.length > 0,
      cents: own.some(({ balanceCents }) => balanceCents !== null)
        ? sum(own)
        : null,
    }
  })
}

/** The coins offered at once; any other is searched. */
export const WELCOME_COINS = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
] as const
