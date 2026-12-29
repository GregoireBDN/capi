/**
 * Where an investment account's invested amount comes from, for the web
 * and the phone. Amounts are integer cents, days `YYYY-MM-DD` strings,
 * quantities exact decimal text.
 */

import type { AccountKind } from './dashboard'
import { formatCalendarDate } from './money'
import { plural } from './plural'

export interface InvestedBase {
  amountCents: number
  on: string
}

export interface UnknownCost {
  quantity: string
  symbol: string
}

/** What the rules read of an account. */
export interface InvestedAccount {
  type: AccountKind
  cryptoSource: 'exchange' | 'wallet' | 'manual' | null
  archivedAt: string | null
}

/** What the rules read of an account's performance. */
export interface InvestedFigures {
  contributionsCents: number | null
  contributionsDate: string | null
  contributionsSource: string | null
  investedBase: InvestedBase | null
  linkedTransfersCount: number
  unknownCostCount: number
  unknownCost?: readonly UnknownCost[]
}

/** The account's invested base, when it has one. */
export function investedBaseOf(account: {
  investedBaseCents: number | null
  investedBaseOn: string | null
}): InvestedBase | null {
  return account.investedBaseCents === null || account.investedBaseOn === null
    ? null
    : { amountCents: account.investedBaseCents, on: account.investedBaseOn }
}

/**
 * What « Montant investi » opens on (#360): the amount typed and its day; else
 * the amount known, on the latest value's day (a statement gives both), or
 * today. Never the amount of today on the typed one's day: the transfers
 * linked since would count twice.
 */
export function investedStart(
  account: Parameters<typeof investedBaseOf>[0],
  performance: { contributionsCents: number | null; valueDate: string | null },
  today: string,
): { amountCents: number | null; on: string } {
  const base = investedBaseOf(account)
  if (base) return base
  const { contributionsCents, valueDate } = performance
  return {
    amountCents: contributionsCents,
    on: valueDate && valueDate < today ? valueDate : today,
  }
}

const BASE_TYPES: readonly AccountKind[] = [
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
]

/**
 * Whether the owner types the account's invested amount (#360): a PEA, a
 * compte-titres (#414), a life insurance or employee savings, not archived. Never a crypto account,
 * whose cost follows its coins (#373: the cost of coins from elsewhere is
 * given in « À préciser »).
 */
export function takesInvestedBase(account: InvestedAccount): boolean {
  if (account.archivedAt !== null) return false
  return BASE_TYPES.includes(account.type)
}

/** « 2 janv. 2026 », « 1er mars 2025 ». */
function dayText(date: string): string {
  return formatCalendarDate(date).replace(/^1 /, '1er ')
}

/** « 0,1 BTC », exact. */
function coinText(coin: UnknownCost) {
  return `${coin.quantity.replace('.', ',')} ${coin.symbol}`
}

/** « 0,1 BTC et 2 ETH sans coût connu », or null. */
function unknownCostText(unknown: readonly UnknownCost[]): string | null {
  if (unknown.length === 0) return null
  const coins = unknown.map(coinText)
  const list =
    coins.length === 1
      ? coins[0]
      : `${coins.slice(0, -1).join(', ')} et ${coins.at(-1)}`
  return `${list} sans coût connu`
}

/**
 * Where the account's invested amount comes from, in one short line (#360,
 * #373): « D’après vos exports », « Saisi au 2 janv. 2026 + 3 virements
 * liés », « Au prix d’achat des cryptos reçues »… Null when it is unknown.
 */
export function investedSourceText(
  account: Pick<InvestedAccount, 'type' | 'cryptoSource'>,
  performance: InvestedFigures,
): string | null {
  const {
    contributionsCents,
    contributionsDate,
    contributionsSource,
    investedBase,
    linkedTransfersCount,
    unknownCostCount,
  } = performance
  if (contributionsCents === null) return null
  if (account.type === 'crypto') {
    const unknown = unknownCostText(performance.unknownCost ?? [])
    const base =
      account.cryptoSource === 'exchange'
        ? 'D’après vos exports, au prix d’achat'
        : linkedTransfersCount > 0
          ? 'Au prix d’achat des cryptos reçues de vos plateformes'
          : 'Au prix de revient de vos cryptos'
    return unknown ? `${base} · hors ${unknown}` : base
  }
  const linked =
    linkedTransfersCount > 0
      ? ` + ${plural(linkedTransfersCount, 'virement lié', 'virements liés')}`
      : ''
  const unknown =
    unknownCostCount > 0
      ? ` · dont ${plural(unknownCostCount, 'virement', 'virements')} de montant inconnu`
      : ''
  if (contributionsSource === 'base' && investedBase) {
    return `Saisi au ${dayText(investedBase.on)}${linked}${unknown}`
  }
  if (contributionsSource === 'lines') {
    return 'D’après le prix de revient de vos lignes'
  }
  if (contributionsSource === 'links') {
    return `D’après ${plural(linkedTransfersCount, 'virement lié', 'virements liés')}${unknown}`
  }
  return contributionsDate
    ? `Saisi sur la valeur du ${dayText(contributionsDate)}${linked}${unknown}`
    : null
}
