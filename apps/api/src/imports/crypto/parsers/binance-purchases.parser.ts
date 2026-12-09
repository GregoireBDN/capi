import type { CsvRecord } from '#/imports/history/csv'
import type { ParseIssue } from '#/imports/parsers/parsed-row'
import { formatQuantity, MAX_MONEY_CENTS, parseQuantity } from '../quantity'
import {
  cell,
  findHeader,
  type HeaderMatch,
  headerKey,
  parseTicker,
  parseUtcTimestamp,
  readRecords,
  widthIssue,
} from './common'

/**
 * Binance's purchase histories (#904): what a `Buy Crypto With Fiat` line of
 * the « Transactions » export cost, which that export never says.
 *
 * - « Achats avec carte » (Buy Crypto history): one line per card, Apple Pay
 *   or third-party purchase: `Montant à dépenser` (`200.00 EUR`, fees
 *   included), `Montant à recevoir` (`0.00412345 BTC`), `Statut`.
 * - « Achats récurrents » (recurring plans): one line per plan:
 *   `Montant par unité de temps` (`25 EUR`, one execution, fees included),
 *   `Montant payé` (every execution), `Montant total de l’achat`
 *   (`0.00600000 BTC`, every execution).
 *
 * Neither file holds movements: they only give a cost to lines of the
 * Transactions export already imported (`purchase-costs.ts`). Methods,
 * prices, fees and ids are never kept. Pure: no I/O, no logging.
 */

export interface CardPurchase {
  lineNumber: number
  /** UTC instant of the order (the coins arrive a few minutes later). */
  occurredAt: string
  asset: string
  /** Exact decimal received. */
  quantity: string
  /** Amount spent, fees included, in cents of `currency`. */
  spentCents: number
  currency: string
}

export interface RecurringPlan {
  lineNumber: number
  /** UTC instant the plan was set up (its first execution follows). */
  startedAt: string
  asset: string
  /** One execution, fees included, in cents of `currency`. */
  perExecutionCents: number
  /** Every execution together. */
  paidCents: number
  /** Exact decimal received over every execution. */
  totalQuantity: string
  currency: string
}

export type PurchaseHistory =
  | { format: 'binance_card'; purchases: CardPurchase[]; issues: ParseIssue[] }
  | {
      format: 'binance_recurring'
      plans: RecurringPlan[]
      issues: ParseIssue[]
    }

const CARD_ALIASES = {
  time: ['duree', 'date(utc)', 'date', 'time'],
  method: ['methode', 'method'],
  spend: ['montant a depenser', 'amount', 'spend amount'],
  receive: ['montant a recevoir', 'final amount', 'receive amount'],
  status: ['statut', 'status'],
} as const
const CARD_REQUIRED = ['time', 'method', 'spend', 'receive', 'status'] as const

const RECURRING_ALIASES = {
  time: ['date', 'date(utc)', 'duree'],
  fiat: ['monnaie fiat', 'fiat currency', 'fiat'],
  perExecution: ['montant par unite de temps', 'amount per period'],
  paid: ['montant paye', 'amount paid'],
  total: [
    'montant total de l’achat',
    "montant total de l'achat",
    'total purchase amount',
  ],
  status: ['statut', 'status'],
} as const
const RECURRING_REQUIRED = [
  'time',
  'perExecution',
  'paid',
  'total',
  'status',
] as const

export function findCardHeader(records: CsvRecord[]): HeaderMatch | null {
  return findHeader(records, CARD_ALIASES, CARD_REQUIRED)
}

export function findRecurringHeader(records: CsvRecord[]): HeaderMatch | null {
  return findHeader(records, RECURRING_ALIASES, RECURRING_REQUIRED)
}

/** `200.00 EUR`, `25 EUR` → cents and currency; null if unreadable. */
export function parseFiatAmount(
  text: string,
): { cents: number; currency: string } | null {
  const match = /^(\d{1,12})(?:\.(\d{1,8}))?\s*([A-Za-z]{3})$/.exec(text.trim())
  if (!match) return null
  const [, integer, fraction = '', currency] = match
  // Cents only: a third decimal that is not zero is not a money amount.
  if (/[1-9]/.test(fraction.slice(2))) return null
  const cents =
    Number(integer) * 100 + Number(fraction.slice(0, 2).padEnd(2, '0'))
  if (cents > MAX_MONEY_CENTS) return null
  return { cents, currency: currency.toUpperCase() }
}

/** `0.00412345 BTC` → exact quantity and ticker; null if unreadable. */
export function parseCoinAmount(
  text: string,
): { quantity: bigint; asset: string } | null {
  const parts = text.trim().split(/\s+/)
  if (parts.length !== 2) return null
  const quantity = parseQuantity(parts[0])
  const asset = parseTicker(parts[1])
  if (quantity === null || quantity < 0n || !asset) return null
  return { quantity, asset }
}

/** Status of a purchase that never went through. */
const FAILED = new Set(['failed', 'echec', 'echoue', 'refused', 'expired'])

export function parsePurchaseHistory(text: string): PurchaseHistory | null {
  const { records, issues } = readRecords(text)
  const card = findCardHeader(records)
  if (card)
    return { format: 'binance_card', ...readCard(records, card, issues) }
  const recurring = findRecurringHeader(records)
  if (recurring) {
    return {
      format: 'binance_recurring',
      ...readRecurring(records, recurring, issues),
    }
  }
  return null
}

function readCard(
  records: CsvRecord[],
  header: HeaderMatch,
  issues: ParseIssue[],
) {
  const purchases: CardPurchase[] = []
  for (const { lineNumber, fields } of records.slice(header.index + 1)) {
    const issue = (message: string) => issues.push({ lineNumber, message })
    const width = widthIssue(fields, header)
    if (width) {
      issue(width)
      continue
    }
    // A failed purchase took nothing and brought nothing in.
    if (FAILED.has(headerKey(cell(fields, header.columns, 'status')))) continue
    const occurredAt = parseUtcTimestamp(cell(fields, header.columns, 'time'))
    if (!occurredAt) {
      issue('Date illisible')
      continue
    }
    const spent = parseFiatAmount(cell(fields, header.columns, 'spend'))
    if (!spent) {
      issue('Montant illisible')
      continue
    }
    const received = parseCoinAmount(cell(fields, header.columns, 'receive'))
    if (!received) {
      issue('Quantité illisible')
      continue
    }
    if (received.quantity === 0n || spent.cents === 0) continue
    purchases.push({
      lineNumber,
      occurredAt,
      asset: received.asset,
      quantity: formatQuantity(received.quantity),
      spentCents: spent.cents,
      currency: spent.currency,
    })
  }
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return { purchases, issues }
}

function readRecurring(
  records: CsvRecord[],
  header: HeaderMatch,
  issues: ParseIssue[],
) {
  const plans: RecurringPlan[] = []
  for (const { lineNumber, fields } of records.slice(header.index + 1)) {
    const issue = (message: string) => issues.push({ lineNumber, message })
    const width = widthIssue(fields, header)
    if (width) {
      issue(width)
      continue
    }
    if (FAILED.has(headerKey(cell(fields, header.columns, 'status')))) continue
    const startedAt = parseUtcTimestamp(cell(fields, header.columns, 'time'))
    if (!startedAt) {
      issue('Date illisible')
      continue
    }
    const perExecution = parseFiatAmount(
      cell(fields, header.columns, 'perExecution'),
    )
    const paid = parseFiatAmount(cell(fields, header.columns, 'paid'))
    if (!perExecution || !paid || perExecution.currency !== paid.currency) {
      issue('Montant illisible')
      continue
    }
    const total = parseCoinAmount(cell(fields, header.columns, 'total'))
    if (!total) {
      issue('Quantité illisible')
      continue
    }
    // A plan stopped before its first execution bought nothing.
    if (paid.cents === 0 || total.quantity === 0n) continue
    if (perExecution.cents === 0 || paid.cents % perExecution.cents !== 0) {
      issue('Montant illisible')
      continue
    }
    plans.push({
      lineNumber,
      startedAt,
      asset: total.asset,
      perExecutionCents: perExecution.cents,
      paidCents: paid.cents,
      totalQuantity: formatQuantity(total.quantity),
      currency: paid.currency,
    })
  }
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return { plans, issues }
}
