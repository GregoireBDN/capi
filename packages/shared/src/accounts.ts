/**
 * The accounts as Patrimoine lists them, for the web and the phone: what a
 * row says of an account, which ones are investments, the crypto accounts as
 * one row. Amounts are integer cents, days `YYYY-MM-DD` strings.
 */

import { currentDay } from './calendar'
import type { AccountKind } from './dashboard'
import { daysBetween } from './days'
import { maskAmount } from './discreet'
import { formatCents } from './money'

/** French names of the account types. */
export const ACCOUNT_TYPE_LABELS: Record<AccountKind, string> = {
  checking: 'Compte courant',
  savings: 'Livret d’épargne',
  brokerage: 'PEA',
  securities: 'Compte-titres',
  life_insurance: 'Assurance vie',
  employee_savings: 'Épargne salariale',
  crypto: 'Crypto',
  meal_voucher: 'Titres-restaurant',
  gift_card: 'Carte cadeau',
}

/**
 * Checking and savings accounts are fed by imports, the meal-voucher and
 * gift cards by hand (all by transactions); the rest by snapshots.
 */
export function isInvestmentType(type: AccountKind): boolean {
  return (
    type !== 'checking' &&
    type !== 'savings' &&
    type !== 'meal_voucher' &&
    type !== 'gift_card'
  )
}

/**
 * A PEA and a compte-titres are made of their titles and how many (#1955,
 * the owner: « on ne met jamais le solde »): no value is ever typed there.
 */
export function holdsTitles(
  type: AccountKind | undefined,
): type is 'brokerage' | 'securities' {
  return type === 'brokerage' || type === 'securities'
}

/**
 * Days after which a typed balance is due again (#775): once a month, as the
 * API's `BALANCE_ONLY_STALE_AFTER_DAYS`.
 */
const BALANCE_ONLY_STALE_AFTER_DAYS = 31

/** A « Solde seul » balance a month old or missing (#775). */
export function balanceDue(
  account: { balanceDate: string | null },
  today: string = currentDay(),
): boolean {
  return (
    account.balanceDate === null ||
    daysBetween(account.balanceDate, today) > BALANCE_ONLY_STALE_AFTER_DAYS
  )
}

export interface AccountListItem {
  id: string
  name: string
  type: AccountKind
  institution: string | null
  valueCents: number | null
  /** Date the value is known at; null without any. */
  valueDate: string | null
  /** The value is an estimated month end (#939). */
  valueEstimated?: boolean
  /** Investments: value - contributions, null when contributions are unknown. */
  gainCents?: number | null
  returnRate?: number | null
  /** Investments: the value is older than the account's update rhythm. */
  stale?: boolean
  /**
   * What the row opens: the account page (default), the transactions of
   * the account (cash accounts on the dashboard), or the Crypto page (the
   * crypto accounts' one row on Comptes, #713).
   */
  link?: 'account' | 'transactions' | 'crypto'
}

/** The fields of an account a row reads. */
export interface ListedAccount {
  id: string
  name: string
  type: AccountKind
  institution: string | null
  balanceCents: number | null
  balanceDate: string | null
  balanceEstimated?: boolean
  balanceOnly: boolean
}

/** The fields of an investment's summary a row reads. */
export interface ListedInvestment {
  valueCents: number | null
  valueDate: string | null
  valueEstimated: boolean
  gainCents: number | null
  returnRate: number | null
  stale: boolean
}

/** A row of the lists: investments carry their value, gain and staleness. */
export function listItem(
  account: ListedAccount,
  summary?: ListedInvestment,
  today: string = currentDay(),
): AccountListItem {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    institution: account.institution,
    valueCents: summary ? summary.valueCents : account.balanceCents,
    valueDate: summary ? summary.valueDate : account.balanceDate,
    valueEstimated: summary
      ? summary.valueEstimated
      : account.balanceEstimated === true,
    gainCents: summary?.gainCents ?? null,
    returnRate: summary?.returnRate ?? null,
    stale:
      summary?.stale ?? (account.balanceOnly && balanceDue(account, today)),
  }
}

/**
 * The crypto accounts as one row of the investments (#713): their total,
 * gain and latest value, opening the Crypto page, where each of them is.
 * Null without any.
 */
export function cryptoRow(rows: AccountListItem[]): AccountListItem | null {
  if (rows.length === 0) return null
  if (rows.length === 1) {
    return {
      ...rows[0],
      id: 'crypto',
      name: 'Crypto',
      institution: null,
      link: 'crypto',
    }
  }
  const known = rows.filter((row) => row.valueCents !== null)
  const dates = rows
    .map((row) => row.valueDate)
    .filter((date): date is string => date !== null)
    .sort()
  return {
    id: 'crypto',
    name: 'Crypto',
    type: 'crypto',
    institution: null,
    valueCents:
      known.length === 0
        ? null
        : known.reduce((total, row) => total + (row.valueCents ?? 0), 0),
    valueDate: dates.at(-1) ?? null,
    gainCents: rows.every((row) => row.gainCents != null)
      ? rows.reduce((total, row) => total + (row.gainCents ?? 0), 0)
      : null,
    returnRate: null,
    stale: rows.some((row) => row.stale),
    link: 'crypto',
  }
}

/** The investments' rows: each account, then the crypto ones as one row. */
export function investmentRows(rows: AccountListItem[]): AccountListItem[] {
  const crypto = cryptoRow(rows.filter((row) => row.type === 'crypto'))
  return [
    ...rows.filter((row) => row.type !== 'crypto'),
    ...(crypto ? [crypto] : []),
  ]
}

/** Words that, in an account's name, already say its type. */
const TYPE_WORDS: Record<AccountKind, string[]> = {
  checking: ['compte courant', 'courant', 'compte cheques', 'compte joint'],
  savings: ['livret', 'ldds', 'lep', 'pel', 'cel', 'epargne'],
  brokerage: ['pea'],
  securities: ['cto', 'compte titres', 'compte-titres', 'bourse'],
  life_insurance: ['assurance vie', 'assurance-vie', 'per'],
  employee_savings: ['pee', 'perco', 'pereco', 'epargne salariale'],
  crypto: ['crypto', 'bitcoin', 'btc', 'ethereum', 'eth', 'wallet'],
  meal_voucher: [
    'titres-restaurant',
    'titres restaurant',
    'titre-restaurant',
    'titre restaurant',
    'tickets restaurant',
    'ticket restaurant',
    'ticket resto',
    'carte resto',
  ],
  gift_card: ['carte cadeau', 'cheque cadeau', 'bon d achat', 'bon cadeau'],
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** True when the account's name already says its type (« Livret A »). */
export function nameSaysType(name: string, type: AccountKind): boolean {
  const words = ` ${normalize(name).replace(/[^a-z0-9-]+/g, ' ')} `
  return TYPE_WORDS[type].some((word) => words.includes(` ${word} `))
}

const shortDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const longDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `au 31 oct.` this year (Europe/Paris), `au 31 oct. 2025` before. */
export function valueDateText(
  date: string,
  today: string = currentDay(),
): string {
  const [year, month, day] = date.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  const format = date.slice(0, 4) === today.slice(0, 4) ? shortDate : longDate
  return `au ${format.format(utc)}`
}

/**
 * Under an account's name: its type (unless the list or the name says it),
 * its institution and the day its value is known at, « · » between them.
 */
export function accountSubtitle(
  account: AccountListItem,
  impliedTypes: AccountKind[] = [],
  today: string = currentDay(),
): string {
  const showType =
    !impliedTypes.includes(account.type) &&
    !nameSaysType(account.name, account.type)
  return [
    showType ? ACCOUNT_TYPE_LABELS[account.type] : null,
    account.institution,
    account.valueDate === null
      ? 'aucune valeur'
      : account.valueEstimated
        ? `estimé ${valueDateText(account.valueDate, today)}`
        : valueDateText(account.valueDate, today),
  ]
    .filter((part): part is string => Boolean(part))
    .join(' · ')
}

/** « +2 000,00 € », « -150,00 € », « 0,00 € ». */
export function signedCents(cents: number): string {
  return maskAmount(`${cents > 0 ? '+' : ''}${formatCents(cents)}`)
}

const percentSize = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
})

/**
 * `0.042` → « +4,2 % », `-0.1` → « -10 % », `0` → « 0 % ». The sign is
 * written here: the iPhone's engine (Hermes) ignores `signDisplay`.
 */
export function formatSignedRate(ratio: number): string {
  const text = percentSize.format(Math.abs(ratio))
  if (!/[1-9]/.test(text)) return text
  return (ratio > 0 ? '+' : '-') + text
}

/** How a figure reads: gained, lost or neither. */
export type GainTone = 'good' | 'bad' | 'neutral'

export const gainTone = (cents: number | null | undefined): GainTone =>
  cents == null || cents === 0 ? 'neutral' : cents > 0 ? 'good' : 'bad'

/**
 * After a row's value on a phone (#344, « D. Nom puis chiffres »): the rate,
 * else the gain, else nothing. A value to update says so under the account's
 * name instead (« À mettre à jour », the owner, 2026-12-30).
 */
export function rowAside(
  account: AccountListItem,
): { text: string; tone: GainTone } | null {
  if (account.stale) return null
  if (account.gainCents == null) return null
  return {
    tone: gainTone(account.gainCents),
    text:
      account.returnRate != null
        ? formatSignedRate(account.returnRate)
        : signedCents(account.gainCents),
  }
}
