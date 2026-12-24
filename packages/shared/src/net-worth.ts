/**
 * Net worth page logic, for the web and the phone: which month ends the chart shows, the deltas of a month end and
 * its breakdown by account type. Amounts are integer cents; months are
 * `YYYY-MM` calendar months, compared as strings.
 */

import { ACCOUNT_TYPE_LABELS } from './accounts'
import { formatMonth, shiftMonth } from './calendar'
import type { AccountKind } from './dashboard'

/** What the rules read of a month of the history. */
export interface HistoryMonth {
  month: string
  netWorthCents: number | null
  accounts: { accountId: string; type: AccountKind; balanceCents: number }[]
}

/** What the breakdown reads of an account of the list. */
export interface WorthAccount {
  id: string
  name: string
  group: 'cash' | 'investments'
}

/** Months of history fetched by the page: the API maximum (five years). */
export const NET_WORTH_HISTORY_MONTHS = 60

export const NET_WORTH_PERIODS = ['6m', '12m', 'all'] as const
export type NetWorthPeriod = (typeof NET_WORTH_PERIODS)[number]
export const DEFAULT_NET_WORTH_PERIOD: NetWorthPeriod = '12m'

export const NET_WORTH_PERIOD_LABELS: Record<NetWorthPeriod, string> = {
  '6m': '6 mois',
  '12m': '12 mois',
  all: 'Tout',
}

const PERIOD_MONTHS: Record<NetWorthPeriod, number | null> = {
  '6m': 6,
  '12m': 12,
  all: null,
}

/**
 * What the selected point is: today's figure for the month in progress
 * (« Aujourd’hui »), else the month end (« Fin octobre 2026 »).
 */
export function pointTitle(month: string, isCurrent: boolean): string {
  return isCurrent ? 'Aujourd’hui' : `Fin ${formatMonth(month).toLowerCase()}`
}

/** A month end with a known net worth. */
export type NetWorthPoint<T extends HistoryMonth = HistoryMonth> = T & {
  netWorthCents: number
}

function isKnown<T extends HistoryMonth>(month: T): month is NetWorthPoint<T> {
  return month.netWorthCents !== null
}

/**
 * Month ends plotted for `period`, oldest first: up to `lastMonth` (the
 * month the data stops in, so an empty current month is never shown), from
 * the first month with a known net worth, the last 6 or 12 of them or all.
 */
export function netWorthSeries<T extends HistoryMonth>(
  months: T[],
  lastMonth: string,
  period: NetWorthPeriod,
): NetWorthPoint<T>[] {
  const known = months
    .filter((month) => month.month <= lastMonth)
    .filter((month) => isKnown(month))
  const count = PERIOD_MONTHS[period]
  return count === null ? known : known.slice(-count)
}

/** Net worth at the end of `month`, or null when unknown or not fetched. */
function netWorthAt(months: HistoryMonth[], month: string): number | null {
  return months.find((item) => item.month === month)?.netWorthCents ?? null
}

type NetWorthDeltaKey = 'month' | 'year' | 'yearStart'

export interface NetWorthDelta {
  key: NetWorthDeltaKey
  /** Month end compared with (`YYYY-MM`). */
  since: string
  /** Change since that month end, or null when its net worth is unknown. */
  cents: number | null
}

/**
 * Change of the net worth at the end of `month` over 1 month, 12 months and
 * since the start of its year (the end of the previous December). The start
 * of the year is left out in January, where it is the 1-month change.
 */
export function netWorthDeltas(
  months: HistoryMonth[],
  month: string,
): NetWorthDelta[] {
  const current = netWorthAt(months, month)
  const delta = (key: NetWorthDeltaKey, since: string): NetWorthDelta => {
    const before = netWorthAt(months, since)
    return {
      key,
      since,
      cents: current === null || before === null ? null : current - before,
    }
  }
  const deltas = [
    delta('month', shiftMonth(month, -1)),
    delta('year', shiftMonth(month, -12)),
  ]
  const yearStart = `${Number(month.slice(0, 4)) - 1}-12`
  if (yearStart !== shiftMonth(month, -1)) {
    deltas.push(delta('yearStart', yearStart))
  }
  return deltas
}

interface BreakdownAccount {
  accountId: string
  /** From the accounts list; null for an account it does not have. */
  account: WorthAccount | null
  balanceCents: number
}

export interface TypeBreakdown {
  type: AccountKind
  label: string
  totalCents: number
  accounts: BreakdownAccount[]
}

const TYPE_ORDER = Object.keys(ACCOUNT_TYPE_LABELS) as AccountKind[]

/**
 * Net worth at a month end by account type (checking, savings, PEA, life
 * insurance, employee savings, crypto, in that order), each with its
 * accounts in display order. Types without a balance are left out. The
 * totals add up to the month's `netWorthCents`: they split the same
 * per-account balances.
 */
export function breakdownByType(
  month: HistoryMonth,
  accounts: WorthAccount[],
): TypeBreakdown[] {
  const byId = new Map(accounts.map((account) => [account.id, account]))
  return TYPE_ORDER.flatMap((type) => {
    const items = month.accounts
      .filter((balance) => balance.type === type)
      .map((balance) => ({
        accountId: balance.accountId,
        account: byId.get(balance.accountId) ?? null,
        balanceCents: balance.balanceCents,
      }))
    if (items.length === 0) return []
    return [
      {
        type,
        label: ACCOUNT_TYPE_LABELS[type],
        totalCents: items.reduce((sum, item) => sum + item.balanceCents, 0),
        accounts: items,
      },
    ]
  })
}

export interface BreakdownSection {
  id: 'cash' | 'investments' | 'crypto'
  title: string
  totalCents: number
  /** One row per account, its type kept for its picture. */
  accounts: (BreakdownAccount & { type: AccountKind })[]
}

const SECTION_OF: Record<AccountKind, BreakdownSection['id']> = {
  checking: 'cash',
  savings: 'cash',
  meal_voucher: 'cash',
  gift_card: 'cash',
  brokerage: 'investments',
  securities: 'investments',
  life_insurance: 'investments',
  employee_savings: 'investments',
  crypto: 'crypto',
}

const SECTION_TITLES: Record<BreakdownSection['id'], string> = {
  cash: 'Liquidités',
  investments: 'Placements',
  crypto: 'Crypto',
}

/**
 * The breakdown as the dashboard's « Soldes » reads (#1095, the owner's
 * « un élément par compte »): Liquidités, Placements, Crypto, each with its
 * accounts one by one (in the types' order) and its total. An empty section
 * is left out.
 */
export function breakdownSections(types: TypeBreakdown[]): BreakdownSection[] {
  return (['cash', 'investments', 'crypto'] as const).flatMap((id) => {
    const inside = types.filter((type) => SECTION_OF[type.type] === id)
    if (inside.length === 0) return []
    return [
      {
        id,
        title: SECTION_TITLES[id],
        totalCents: inside.reduce((sum, type) => sum + type.totalCents, 0),
        accounts: inside.flatMap((type) =>
          type.accounts.map((account) => ({ ...account, type: type.type })),
        ),
      },
    ]
  })
}

/* ---------------------------------------------------------------------------
 * « Les carrés »: what the net worth is made of, one square per type
 * ------------------------------------------------------------------------- */

/** « 36 % », whole percents. */
export const sharePercent = (share: number) =>
  share > 0 && share < 0.01 ? '< 1 %' : `${Math.round(share * 100)} %`

/** Past this many squares, the smallest types share « Autres ». */
const MAX_SQUARES = 6
/** Below this share of the area a square shows no words. */
export const SQUARE_NO_TEXT = 0.03
/** Below this share it shows its name only, no percentage. */
export const SQUARE_NAME_ONLY = 0.07

export interface WorthSquare {
  /** An account type, or `others`. */
  key: AccountKind | 'others'
  label: string
  cents: number
}

export interface PlacedSquare extends WorthSquare {
  /** Position and size in % of the whole. */
  x: number
  y: number
  w: number
  h: number
}

/** The types with money, largest first, the smallest folded into « Autres ». */
export function worthSquares(month: HistoryMonth): WorthSquare[] {
  const types = breakdownByType(month, [])
    .filter((type) => type.totalCents > 0)
    .sort((a, b) => b.totalCents - a.totalCents)
    .map((type) => ({
      key: type.type,
      label: type.label,
      cents: type.totalCents,
    }))
  if (types.length <= MAX_SQUARES) return types
  const kept = types.slice(0, MAX_SQUARES - 1)
  const rest = types.slice(MAX_SQUARES - 1)
  return [
    ...kept,
    {
      key: 'others',
      label: 'Autres',
      cents: rest.reduce((sum, type) => sum + type.cents, 0),
    },
  ]
}

interface Box {
  x: number
  y: number
  w: number
  h: number
  /** The box's width over its height in real units. */
  ratio: number
}

/**
 * Lays the squares out in the box: the list is cut in two halves of about
 * the same weight, the box along its longer side, and again inside each
 * part, so every square is as large as its share.
 */
function place(squares: WorthSquare[], box: Box): PlacedSquare[] {
  if (squares.length === 0) return []
  if (squares.length === 1) {
    const { x, y, w, h } = box
    return [{ ...squares[0], x, y, w, h }]
  }
  const total = squares.reduce((sum, square) => sum + square.cents, 0)
  let cut = 1
  let first = squares[0].cents
  while (cut < squares.length - 1 && first + squares[cut].cents <= total / 2) {
    first += squares[cut].cents
    cut += 1
  }
  const share = first / total
  const wide = box.w * box.ratio >= box.h
  if (wide) {
    const w = box.w * share
    return [
      ...place(squares.slice(0, cut), { ...box, w }),
      ...place(squares.slice(cut), { ...box, x: box.x + w, w: box.w - w }),
    ]
  }
  const h = box.h * share
  return [
    ...place(squares.slice(0, cut), { ...box, h }),
    ...place(squares.slice(cut), { ...box, y: box.y + h, h: box.h - h }),
  ]
}

/** The squares' box: its width over its height. */
export const SQUARES_RATIO = 3 / 2

/** The squares placed in their box, in % of its sides. */
export const placeSquares = (squares: WorthSquare[]): PlacedSquare[] =>
  place(squares, { x: 0, y: 0, w: 100, h: 100, ratio: SQUARES_RATIO })
