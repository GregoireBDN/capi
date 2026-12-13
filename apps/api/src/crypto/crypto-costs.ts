import type { SelectCryptoHolding } from '#/database/schema'
import { formatQuantity } from '#/crypto/imports/quantity'
import { divideHalfEven, formatDecimal, parseDecimal } from '#/common/decimal'
import { parisToday } from '#/common/calendar'
import { toUnits } from './cost-basis'
import type { LoadedCostBasis } from './cost-basis.service'
import type { AssetCostDto, RealisedGainsDto } from './dto/crypto.dto'
import { knownValue, sumDecimals } from './portfolio'

/**
 * What the coins of an account cost and what selling them gained (#373)
 * (#973: split out of `crypto.service.ts`).
 */

/** Whether some of an asset's coins have a known cost. */
export function hasKnownCost(
  cost: Pick<AssetCostDto, 'costCents' | 'quantity' | 'unknownQuantity'>,
): boolean {
  return (
    cost.costCents > 0 || toUnits(cost.unknownQuantity) < toUnits(cost.quantity)
  )
}

type PoolOf = ReadonlyMap<
  string,
  { costCents: number; unknownQuantity: string }
>

/**
 * Each line read from an export or a chain gets its asset's cost in
 * proportion to its quantity (the last one the remainder), when no coin of
 * the asset is of unknown cost; null otherwise. Lines typed by hand are left
 * out.
 */
export function allocateCosts(
  holdings: readonly SelectCryptoHolding[],
  pools: PoolOf,
): Map<string, number | null> {
  const result = new Map<string, number | null>()
  const byAsset = new Map<string, SelectCryptoHolding[]>()
  for (const row of holdings) {
    if (row.origin === 'manual') continue
    byAsset.set(row.assetId, [...(byAsset.get(row.assetId) ?? []), row])
  }
  for (const [assetId, rows] of byAsset) {
    const pool = pools.get(assetId)
    if (!pool || toUnits(pool.unknownQuantity) > 0n) {
      for (const row of rows) result.set(row.id, null)
      continue
    }
    const units = rows.map((row) => toUnits(row.quantity))
    const total = units.reduce((sum, u) => sum + u, 0n)
    let left = BigInt(pool.costCents)
    rows.forEach((row, i) => {
      const share =
        i === rows.length - 1 || total === 0n
          ? left
          : divideHalfEven(BigInt(pool.costCents) * units[i], total)
      left -= share
      result.set(row.id, Number(share))
    })
  }
  return result
}

/**
 * The cost of each asset an account holds (#373, « Prix de revient »): the
 * replay's when it has one, else its lines' typed invested amounts, its
 * coins of unknown cost when a line has none. Largest value first.
 */
export function assetCosts(
  lines: readonly SelectCryptoHolding[],
  values: readonly { valueCents: number | null }[],
  pools: PoolOf,
): AssetCostDto[] {
  const byAsset = new Map<
    string,
    { symbol: string; rows: SelectCryptoHolding[]; values: (number | null)[] }
  >()
  lines.forEach((row, i) => {
    const entry = byAsset.get(row.assetId) ?? {
      symbol: row.symbol,
      rows: [],
      values: [],
    }
    entry.rows.push(row)
    entry.values.push(values[i].valueCents)
    byAsset.set(row.assetId, entry)
  })
  const costs: AssetCostDto[] = []
  for (const [assetId, entry] of byAsset) {
    const quantity = sumDecimals(
      entry.rows.map((row) => formatDecimal(parseDecimal(row.quantity)!)),
    )
    const valueCents = entry.values.some((value) => value === null)
      ? null
      : entry.values.reduce<number>((sum, value) => sum + value!, 0)
    const pool = pools.get(assetId)
    let costCents: number
    let unknownQuantity: string
    if (pool) {
      costCents = pool.costCents
      const unknown = toUnits(pool.unknownQuantity)
      const held = toUnits(quantity)
      unknownQuantity = formatQuantity(unknown > held ? held : unknown)
    } else if (entry.rows.every((row) => row.investedCents !== null)) {
      costCents = entry.rows.reduce((sum, row) => sum + row.investedCents!, 0)
      unknownQuantity = '0'
    } else {
      costCents = 0
      unknownQuantity = quantity
    }
    const known = hasKnownCost({ costCents, quantity, unknownQuantity })
    costs.push({
      assetId,
      symbol: entry.symbol,
      quantity,
      costCents,
      unknownQuantity,
      valueCents,
      gainCents:
        valueCents === null || !known
          ? null
          : knownValue(valueCents, quantity, unknownQuantity) - costCents,
    })
  }
  return costs.sort(
    (a, b) =>
      (b.valueCents ?? -1) - (a.valueCents ?? -1) ||
      a.symbol.localeCompare(b.symbol),
  )
}

/** The account's realised gains (#373): this year (Europe/Paris) and in all. */
export function realisedGains(
  basis: Pick<LoadedCostBasis, 'gains'>,
  accountId: string | null,
  today: string,
): RealisedGainsDto {
  const year = today.slice(0, 4)
  const result: RealisedGainsDto = {
    yearCents: 0,
    totalCents: 0,
    count: 0,
    unknownCount: 0,
  }
  for (const gain of basis.gains) {
    if (accountId !== null && gain.accountId !== accountId) continue
    result.count++
    if (gain.gainCents === null) {
      result.unknownCount++
      continue
    }
    result.totalCents += gain.gainCents
    if (parisToday(new Date(gain.at)).startsWith(year)) {
      result.yearCents += gain.gainCents
    }
  }
  return result
}

export function sumRealised(
  list: readonly RealisedGainsDto[],
): RealisedGainsDto {
  return list.reduce(
    (sum, gains) => ({
      yearCents: sum.yearCents + gains.yearCents,
      totalCents: sum.totalCents + gains.totalCents,
      count: sum.count + gains.count,
      unknownCount: sum.unknownCount + gains.unknownCount,
    }),
    { yearCents: 0, totalCents: 0, count: 0, unknownCount: 0 },
  )
}
