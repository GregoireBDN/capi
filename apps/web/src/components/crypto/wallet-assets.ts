import type { SnapshotDto, ValuedHoldingDto } from '#/api/types.gen'
import { splitParts as sharedSplitParts } from '@capi/shared/crypto-portfolio'
import type {
  SplitAsset,
  SplitPalette,
  SplitPart,
} from '@capi/shared/crypto-portfolio'

import { sumQuantities } from '@capi/shared/crypto-format'

export { shareText } from '@capi/shared/crypto-portfolio'
export type { SplitPart } from '@capi/shared/crypto-portfolio'

/*
 * The wallet page's figures (#294): holdings by asset, the split by asset
 * and the chart's ranges. Pure functions, tested on their own.
 */

/** One asset of the wallet, its lines (one per chain) summed exactly. */
export interface WalletAsset {
  assetId: string
  symbol: string
  name: string
  quantity: string
  /** Null when no line of it has a price. */
  valueCents: number | null
  lines: ValuedHoldingDto[]
  /** The line whose price is shown (they share the asset's price). */
  priced: ValuedHoldingDto | null
}

/**
 * The holdings by asset (#294): ETH read on Ethereum and Arbitrum is one
 * asset; priced assets by value, largest first, those without a price after
 * them by symbol.
 */
export function groupHoldings(
  holdings: readonly ValuedHoldingDto[],
): WalletAsset[] {
  const byAsset = new Map<string, ValuedHoldingDto[]>()
  for (const holding of holdings) {
    byAsset.set(holding.assetId, [
      ...(byAsset.get(holding.assetId) ?? []),
      holding,
    ])
  }
  const assets = [...byAsset.values()].map((lines): WalletAsset => {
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

/**
 * Colours of the split for the assets without one of their own
 * (`@capi/shared/crypto-colors`), by weight; the rest share `--chart-other`.
 */
export const SPLIT_PALETTE: SplitPalette = {
  parts: [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
  ],
  last: 'var(--chart-5)',
  other: 'var(--chart-other)',
}

/** The four largest assets, then « Autres », in the web's colours. */
export const splitParts = (assets: readonly SplitAsset[]): SplitPart[] =>
  sharedSplitParts(assets, SPLIT_PALETTE)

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
  snapshots: readonly SnapshotDto[],
  today: string,
): Range[] {
  const first = snapshots[0]?.date
  if (!first) return []
  const ranges: Range[] = []
  if (first < monthsBefore(today, 6)) ranges.push('6m')
  if (first < monthsBefore(today, 12)) ranges.push('1y')
  return ranges.length === 0 ? [] : [...ranges, 'all']
}
