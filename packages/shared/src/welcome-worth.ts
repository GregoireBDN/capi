/**
 * « Tu as » of the welcome (#1910, the owner's « Le total qui grandit » and
 * « Huit lignes fines », 2027-01-01): what the accounts add up to, its bar
 * in two families (the owner, 2027-01-01: « séparer liquidité et
 * investissement »), and one line for each kind that can be added. Integer
 * cents, from the accounts' own balances; nothing here is stored.
 */

import type { AccountKind } from './dashboard'
import { soonLast } from './module-settings'
import { WELCOME_ACCOUNT_KINDS, WELCOME_KIND_NAMES } from './welcome'
import type { WelcomeAccountKind } from './welcome'

/** What these rules read of an account. */
export interface WorthAccount {
  type: AccountKind
  balanceCents: number | null
}

/** What a crypto account's coins are worth now (`GET /api/crypto/portfolio`). */
export interface CoinsWorth {
  accountId: string
  valueCents: number
}

/**
 * A crypto account's own balance is its last day's close, none the day it is
 * made: what its coins are worth now takes its place, so that coins just
 * added count at once (#1954).
 */
export function withCoinsWorth<TAccount extends WorthAccount & { id: string }>(
  accounts: readonly TAccount[],
  coins: readonly CoinsWorth[] | undefined,
): TAccount[] {
  const worth = new Map(
    coins?.map(({ accountId, valueCents }) => [accountId, valueCents]),
  )
  return accounts.map((account) => {
    const now = worth.get(account.id)
    return now ? { ...account, balanceCents: now } : account
  })
}

/** As « Patrimoine » says it: what can be spent, and what is invested. */
export type WorthFamily = 'liquid' | 'invested'

const FAMILY: Record<AccountKind, WorthFamily> = {
  checking: 'liquid',
  meal_voucher: 'liquid',
  gift_card: 'liquid',
  savings: 'liquid',
  employee_savings: 'invested',
  brokerage: 'invested',
  securities: 'invested',
  life_insurance: 'invested',
  crypto: 'invested',
}

const FAMILY_NAMES: readonly (readonly [WorthFamily, string])[] = [
  ['liquid', 'Liquidités'],
  ['invested', 'Investissements'],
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

/** A line in its family; `soon`, it cannot be added yet. */
export type GroupedLine = WorthLine & { soon: boolean }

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

/**
 * The lines under their family's name, in the bar's order. The kinds closed
 * to the account (`isAccountTypeClosed`) come last, « Bientôt ».
 */
export function worthGroups(
  accounts: readonly WorthAccount[],
  isClosed: (kind: WelcomeAccountKind) => boolean = () => false,
): { key: WorthFamily; label: string; lines: GroupedLine[] }[] {
  const lines = soonLast(
    worthLines(accounts).map((line) => ({
      ...line,
      soon: isClosed(line.kind),
    })),
  )
  return FAMILY_NAMES.map(([key, label]) => ({
    key,
    label,
    lines: lines.filter(({ kind }) => FAMILY[kind] === key),
  }))
}
