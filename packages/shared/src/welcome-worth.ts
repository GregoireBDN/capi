/**
 * « Tu as » of the welcome (#1910, the owner's « Le total qui grandit » and
 * « Huit lignes fines », 2027-01-01): what the accounts add up to, its bar
 * in two families (the owner, 2027-01-01: « séparer liquidité et
 * investissement »), and one line for each kind that can be added. Integer
 * cents, from the accounts' own balances; nothing here is stored.
 */

import type { AccountKind } from './dashboard'
import { moduleOfAccountType } from './modules'
import type { ModuleId } from './modules'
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

/** Whether one of the accounts is invested: « Placements » is then kept. */
export const hasInvested = (
  accounts: readonly Pick<WorthAccount, 'type'>[],
): boolean => accounts.some(({ type }) => FAMILY[type] === 'invested')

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

/** What « Tu as » reads of an account to list it. */
export interface HeldAccount extends WorthAccount {
  /** The day its balance is known at; null without any data. */
  balanceDate: string | null
}

/**
 * Made for a statement then dropped: a bank account with nothing in it. It
 * is not listed, and the next statement of its kind goes to it.
 */
export const isEmptyBankAccount = ({ type, balanceDate }: HeldAccount) =>
  (type === 'checking' || type === 'savings') && balanceDate === null

/** The accounts already there, in the order of the kinds, each one a line. */
export function worthHeld<TAccount extends HeldAccount>(
  accounts: readonly TAccount[],
): TAccount[] {
  const place = (type: AccountKind) =>
    (WELCOME_ACCOUNT_KINDS as readonly string[]).indexOf(type)
  return accounts
    .filter((account) => !isEmptyBankAccount(account))
    .sort((a, b) => place(a.type) - place(b.type))
}

/** The family an account is in, its colour in the bar. */
export const worthFamily = (type: AccountKind): WorthFamily => FAMILY[type]

/** One line to add an account: a kind, as many times as one has some. */
export interface WorthLine {
  kind: WelcomeAccountKind
  label: string
  /** Closed to the account: it cannot be added yet. */
  soon: boolean
}

/**
 * The kinds one a line, under their family's name, in the bar's order. The
 * needs are chosen before (the owner, 2027-01-01): a kind of a module left
 * aside (`isOn`) is not offered, and a family without a line has no name.
 * The kinds closed to the account (`isAccountTypeClosed`), whose own module
 * is never on, follow « Placements »: last, « Bientôt ».
 */
export function worthGroups(
  isOn: (id: ModuleId) => boolean = () => true,
  isClosed: (kind: WelcomeAccountKind) => boolean = () => false,
): { key: WorthFamily; label: string; lines: WorthLine[] }[] {
  const isKept = (kind: WelcomeAccountKind) => {
    const module = isClosed(kind) ? 'investments' : moduleOfAccountType(kind)
    return module === undefined || isOn(module)
  }
  const lines = soonLast(
    WELCOME_ACCOUNT_KINDS.filter(isKept).map((kind) => ({
      kind,
      label: WELCOME_KIND_NAMES[kind],
      soon: isClosed(kind),
    })),
  )
  return FAMILY_NAMES.map(([key, label]) => ({
    key,
    label,
    lines: lines.filter(({ kind }) => FAMILY[kind] === key),
  })).filter((group) => group.lines.length > 0)
}
