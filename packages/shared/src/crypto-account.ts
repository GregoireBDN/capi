/**
 * What a crypto account's page says, for the web and the phone: its lines
 * by asset, each line's words, what its coins cost, how fresh its balances
 * and prices are, and the ranges of its curve. Amounts are integer cents,
 * quantities and prices exact decimal text, days `YYYY-MM-DD` strings.
 */

import {
  coins,
  formatPriceAge,
  formatQuantity,
  sumQuantities,
} from './crypto-format'
import {
  chainFailureText,
  syncFailed
  
} from './crypto-wallet-sync'
import type {WalletSyncStatus} from './crypto-wallet-sync';
import { maskAmount } from './discreet'
import { formatCents, formatWholeEuros } from './money'
import { formatShortDay } from './period'

/** What the rules read of one holding line. */
export interface HoldingLine {
  id: string
  assetId: string
  symbol: string
  name: string
  quantity: string
  location: string
  origin: 'import' | 'sync' | 'manual'
  priceEur: string | null
  priceFetchedAt: string | null
  priceStale: boolean
  valueCents: number | null
  gainCents: number | null
}

/** One asset of the account, its lines (one per chain) summed exactly. */
export interface WalletAsset<TLine extends HoldingLine = HoldingLine> {
  assetId: string
  symbol: string
  name: string
  quantity: string
  /** Null when no line of it has a price. */
  valueCents: number | null
  lines: TLine[]
  /** The line whose price is shown (they share the asset's price). */
  priced: TLine | null
}

/**
 * The holdings by asset (#294): ETH read on Ethereum and Arbitrum is one
 * asset; priced assets by value, largest first, those without a price after
 * them by symbol.
 */
export function groupHoldings<TLine extends HoldingLine>(
  holdings: readonly TLine[],
): WalletAsset<TLine>[] {
  const byAsset = new Map<string, TLine[]>()
  for (const holding of holdings) {
    byAsset.set(holding.assetId, [
      ...(byAsset.get(holding.assetId) ?? []),
      holding,
    ])
  }
  const assets = [...byAsset.values()].map((lines): WalletAsset<TLine> => {
    const valued = lines.filter((line) => line.valueCents !== null)
    return {
      assetId: lines[0].assetId,
      symbol: lines[0].symbol,
      name: lines[0].name,
      quantity: sumQuantities(lines.map((line) => line.quantity)),
      valueCents:
        valued.length === 0
          ? null
          : valued.reduce((sum, line) => sum + (line.valueCents ?? 0), 0),
      // The largest line first (Ethereum before Arbitrum).
      lines: [...lines].sort(
        (a, b) => (b.valueCents ?? 0) - (a.valueCents ?? 0),
      ),
      priced: lines.find((line) => line.priceEur !== null) ?? null,
    }
  })
  return assets.sort((a, b) =>
    a.valueCents === null || b.valueCents === null
      ? a.valueCents === b.valueCents
        ? a.symbol.localeCompare(b.symbol)
        : a.valueCents === null
          ? 1
          : -1
      : b.valueCents - a.valueCents || a.symbol.localeCompare(b.symbol),
  )
}

/** Whether the list holds both lines typed by hand and lines read. */
export const mixedOrigins = (holdings: readonly HoldingLine[]): boolean =>
  holdings.some((holding) => holding.origin !== 'manual') &&
  holdings.some((holding) => holding.origin === 'manual')

/** A token added by its contract: it has no price to look up (#269). */
export function isContractAsset(assetId: string): boolean {
  return assetId.startsWith('erc20.')
}

/** Badge of a holding line computed from an import or a sync. */
export const DERIVED_ORIGIN_LABELS: Record<'import' | 'sync', string> = {
  import: 'Importé',
  sync: 'Synchronisé',
}

/**
 * From 1 000 € a row drops the cents (« 2 871 € »), so the line's name
 * keeps its room on a phone (#323); the totals keep them.
 */
const WHOLE_FROM_CENTS = 100_000

export const rowAmount = (cents: number): string =>
  Math.abs(cents) >= WHOLE_FROM_CENTS
    ? formatWholeEuros(cents)
    : formatCents(cents)

const wholeEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})

/** The sign is written by hand: Hermes ignores `signDisplay`. */
export const rowGain = (cents: number): string => {
  const sign = cents > 0 ? '+' : cents < 0 ? '-' : ''
  const size = Math.abs(cents)
  return maskAmount(
    sign +
      (size >= WHOLE_FROM_CENTS
        ? wholeEuros.format(size / 100)
        : formatCents(size)),
  )
}

/**
 * Where the line is held, when it says more than the asset's name (a
 * chain's line is located on « Ethereum »: said once).
 */
export function holdingPlace(
  holding: Pick<HoldingLine, 'name' | 'location'>,
): string {
  return holding.location !== holding.name ? holding.location : ''
}

/** A line's first words: where it is held, else the coin's name. */
export const holdingTitle = (holding: HoldingLine): string =>
  holdingPlace(holding) || holding.name || holding.symbol

/** « 0,5 BTC · à la main »: the quantity, then where the line comes from
 * when the list mixes both. */
export function holdingDetails(holding: HoldingLine, mixed: boolean): string {
  return [
    `${formatQuantity(holding.quantity)} ${holding.symbol}`,
    mixed
      ? holding.origin === 'manual'
        ? 'à la main'
        : DERIVED_ORIGIN_LABELS[holding.origin].toLowerCase()
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export interface HoldingStatus {
  text: string
  tone: 'muted' | 'warn' | 'good' | 'bad'
}

/**
 * What ends a line's second row: the gain, or why there is no value.
 * `settling`: the live step is due or running, a stale price is not news.
 */
export function holdingStatus(
  holding: HoldingLine,
  settling: boolean,
): HoldingStatus | null {
  if (holding.priceEur === null) {
    return isContractAsset(holding.assetId)
      ? { text: 'sans cours', tone: 'muted' }
      : { text: 'cours inconnu', tone: 'warn' }
  }
  if (holding.priceStale && !settling) {
    return { text: 'non à jour', tone: 'warn' }
  }
  if (holding.gainCents === null) return null
  return {
    text: rowGain(holding.gainCents),
    tone: holding.gainCents >= 0 ? 'good' : 'bad',
  }
}

/**
 * The age of the oldest price shown (« il y a 3 h »), said once for the
 * whole list rather than on each line (#323).
 */
export function oldestPriceAge(
  holdings: readonly Pick<HoldingLine, 'priceFetchedAt'>[],
  now: Date,
): string | null {
  const dates = holdings
    .map((holding) => holding.priceFetchedAt)
    .filter((at): at is string => at !== null)
  if (dates.length === 0) return null
  const oldest = dates.reduce((a, b) =>
    Date.parse(a) <= Date.parse(b) ? a : b,
  )
  return formatPriceAge(oldest, now)
}

/** What the rules read of an asset's cost. */
export interface AssetCost {
  symbol: string
  costCents: number
  unknownQuantity: string
  gainCents: number | null
}

/**
 * « Prix de revient 15 000,00 € · résultat +2 000,00 € », then « dont 0,1
 * BTC sans coût connu » (#373): what an asset's coins cost, never a dash.
 */
export function costLines(cost: AssetCost): string[] {
  const unknown =
    cost.unknownQuantity !== '0' && /[1-9]/.test(cost.unknownQuantity)
  const allUnknown = unknown && cost.costCents === 0 && cost.gainCents === null
  if (allUnknown) return [`Prix de revient inconnu : à préciser`]
  const gain =
    cost.gainCents === null
      ? ''
      : ` · résultat ${maskAmount(`${cost.gainCents > 0 ? '+' : ''}${formatCents(cost.gainCents)}`)}`
  return [
    `Prix de revient ${formatCents(cost.costCents)}${gain}`,
    ...(unknown
      ? [
          `dont ${coins({ quantity: cost.unknownQuantity, symbol: cost.symbol })} sans coût connu`,
        ]
      : []),
  ]
}

/** What the rules read of an account's valued holdings. */
export interface AccountHoldings {
  holdings: readonly HoldingLine[]
  totals: { staleCount: number; missingPriceCount: number }
  priceApiEnabled: boolean
  refreshDue: boolean
  refreshFailed: boolean
  sync: WalletSyncStatus | null
}

/** « Cours non actualisés » is worth saying. */
export function staleShown(
  data: {
    refreshDue: boolean
    refreshFailed: boolean
    totals: { staleCount: number }
  },
  refreshing: boolean,
): boolean {
  if (refreshing) return false
  return data.refreshFailed || (data.totals.staleCount > 0 && !data.refreshDue)
}

export interface WalletStatus {
  /** How fresh the balances are, or what is being read. */
  freshness: { kind: 'busy' | 'off' | 'never' | 'read'; text: string }
  /** The last sync failed with no chain to name. */
  failed: string | null
  /** One line per chain that could not be read. */
  chains: string[]
  stale: string | null
  missing: string | null
}

/**
 * How fresh a wallet's balances are, in one line (#294), then one line per
 * thing that went wrong: a chain not read with its retry time, prices not
 * refreshed, an asset without a price.
 */
export function walletStatus(
  data: AccountHoldings,
  {
    refreshing,
    live,
    now,
  }: {
    /** « Actualiser » is running. */
    refreshing: boolean
    /** The live step after the stored values is running (#381). */
    live: boolean
    now: Date
  },
): WalletStatus {
  const sync = data.sync
  const failed = syncFailed(data)
  const failures = failed && sync ? sync.failedChains : []
  const missing = data.totals.missingPriceCount
  // A sync the live step left running in the background (#381).
  const syncing = sync?.syncing ?? false
  const busy = refreshing || live || syncing
  return {
    freshness: walletFreshness(sync, {
      busy,
      pricesOnly: live && !refreshing && !syncing,
      now,
    }),
    failed:
      failed && failures.length === 0
        ? 'La dernière synchronisation a échoué : soldes de la précédente.'
        : null,
    chains: failures.map((failure) => chainFailureText(failure, now)),
    stale: staleShown(data, busy)
      ? 'Cours non actualisés : les derniers connus sont utilisés.'
      : null,
    missing:
      missing === 0
        ? null
        : missing === 1
          ? 'Un actif sans cours connu : la valeur du compte n’est pas mise à jour.'
          : `${missing} actifs sans cours connu : la valeur du compte n’est pas mise à jour.`,
  }
}

function walletFreshness(
  sync: WalletSyncStatus | null,
  { busy, pricesOnly, now }: { busy: boolean; pricesOnly: boolean; now: Date },
): WalletStatus['freshness'] {
  if (busy) {
    return {
      kind: 'busy',
      text:
        !sync?.enabled || pricesOnly
          ? 'Actualisation des cours…'
          : sync.syncedAt === null
            ? 'Premier scan de vos clés : il peut prendre quelques minutes.'
            : 'Lecture des chaînes…',
    }
  }
  if (!sync?.enabled) {
    return {
      kind: 'off',
      text: sync?.syncedAt
        ? `Soldes lus ${formatPriceAge(sync.syncedAt, now)} · synchronisation désactivée`
        : 'Synchronisation désactivée sur ce serveur : les soldes ne sont pas lus sur la blockchain.',
    }
  }
  if (sync.syncedAt === null) {
    return {
      kind: 'never',
      text: 'Jamais synchronisé : actualisez pour lire vos clés.',
    }
  }
  return {
    kind: 'read',
    text: `Soldes lus ${formatPriceAge(sync.syncedAt, now)}`,
  }
}

/** One value of an account's history. */
export interface HistoryPoint {
  id: string
  date: string
  valueCents: number
  contributionsCents: number | null
}

/**
 * The points of an account's « Évolution » (#366): its stored values, then,
 * for a crypto account, today's live value (holdings × the last known
 * prices, never stored) as the last point.
 */
export function historyPoints<TPoint extends HistoryPoint>(performance: {
  snapshots: TPoint[]
  live: Omit<HistoryPoint, 'id'> | null
}): (TPoint | HistoryPoint)[] {
  const { snapshots, live } = performance
  if (!live) return snapshots
  return [
    ...snapshots.filter((snapshot) => snapshot.date < live.date),
    {
      id: `live-${live.date}`,
      date: live.date,
      valueCents: live.valueCents,
      contributionsCents: live.contributionsCents,
    },
  ]
}

export type Range = '6m' | '1y' | 'all'

export const RANGE_LABELS: Record<Range, string> = {
  '6m': '6 mois',
  '1y': '1 an',
  all: 'Tout',
}

/** `2026-11-19` minus `months` months (clamped to the month's end). */
export function monthsBefore(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 1 - months, 1))
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate()
  target.setUTCDate(Math.min(date, last))
  return target.toISOString().slice(0, 10)
}

/** The ranges that show something more than the shorter one. */
export function chartRanges(
  snapshots: readonly { date: string }[],
  today: string,
): Range[] {
  const first = snapshots[0]?.date
  if (!first) return []
  const ranges: Range[] = []
  if (first < monthsBefore(today, 6)) ranges.push('6m')
  if (first < monthsBefore(today, 12)) ranges.push('1y')
  return ranges.length === 0 ? [] : [...ranges, 'all']
}

/** The range shown: the one chosen when it is offered, else the longest
 * short one, else everything. */
export function shownRange(ranges: readonly Range[], chosen: Range): Range {
  return ranges.includes(chosen)
    ? chosen
    : (ranges.find((range) => range !== 'all') ?? 'all')
}

/** The first day a range shows, `''` for everything. */
export function rangeStart(range: Range, today: string): string {
  return range === '6m'
    ? monthsBefore(today, 6)
    : range === '1y'
      ? monthsBefore(today, 12)
      : ''
}

const dayNumber = (date: string) =>
  Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  ) / 86_400_000

/** The first day of the month after `date`'s. */
function nextMonthStart(date: string): string {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, '0')}-01`
}

const isMonthEnd = (date: string): boolean =>
  dayNumber(date) + 1 === dayNumber(nextMonthStart(date))

const monthsBetween = (from: string, to: string): number =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7))

/**
 * « en un mois » between two month ends, « depuis hier » the day after,
 * « depuis le 30 sept. » otherwise: as short as it can say it (#413).
 */
export function changePeriodText(
  fromDate: string,
  toDate: string | null,
  year: string,
): string {
  if (toDate) {
    if (dayNumber(toDate) - dayNumber(fromDate) === 1) return 'depuis hier'
    if (
      isMonthEnd(fromDate) &&
      isMonthEnd(toDate) &&
      monthsBetween(fromDate, toDate) === 1
    ) {
      return 'en un mois'
    }
  }
  return `depuis le ${formatShortDay(fromDate, year)}`
}
