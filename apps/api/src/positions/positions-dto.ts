import { valueInCents } from '#/common/decimal'
import type * as schema from '#/database/schema'
import { kindOf } from './catalogue/catalogue'
import type { PositionLineDto, PositionsDto } from './dto/positions.dto'
import type { StoredStatement } from './positions.repository'
import { lineCostCents, type PriceSeries, priceOn } from './valuation'

/** What is read of an account to tell what it holds. */
interface StoredPositions {
  statements: readonly StoredStatement[]
  /** The one in force. */
  current: StoredStatement | null
  securities: ReadonlyMap<string, schema.SelectSecurity>
  prices: PriceSeries
}

/** What an account holds on `today`, as the page reads it. */
export function toPositionsDto(
  accountId: string,
  today: string,
  { statements, current, securities, prices }: StoredPositions,
): PositionsDto {
  const lines: PositionLineDto[] = (current?.lines ?? []).map((line) => {
    const security = securities.get(line.securityId)!
    const price = priceOn(prices, line.securityId, today)
    const costCents = lineCostCents(line)
    const valueCents = price
      ? Number(valueInCents(line.quantity, price.priceEur))
      : null
    return {
      securityId: line.securityId,
      isin: security.isin,
      name: security.name,
      ticker: security.ticker,
      kind: kindOf(security.isin),
      quantity: line.quantity,
      unitCostEur: line.unitCostEur,
      costCents,
      priceEur: price?.priceEur ?? null,
      priceDay: price?.day ?? null,
      priceSource: price?.source ?? null,
      valueCents,
      gainCents:
        valueCents !== null && costCents !== null
          ? valueCents - costCents
          : null,
      priceOlderThanStatement: price !== null && price.day < current!.asOf,
    }
  })
  // Largest first, like the crypto assets.
  lines.sort((a, b) => (b.valueCents ?? -1) - (a.valueCents ?? -1))
  const cashCents = current?.cashCents ?? 0
  const priced = lines.filter((line) => line.valueCents !== null)
  const pricedValueCents =
    cashCents + priced.reduce((sum, line) => sum + line.valueCents!, 0)
  const withCost = priced.filter((line) => line.costCents !== null)
  const costCents = withCost.reduce((sum, line) => sum + line.costCents!, 0)
  return {
    accountId,
    asOf: current?.asOf ?? null,
    cashCents,
    lines,
    totals: {
      valueCents: priced.length === lines.length ? pricedValueCents : null,
      pricedValueCents,
      costCents,
      gainCents:
        withCost.reduce((sum, line) => sum + line.valueCents!, 0) - costCents,
      withoutPriceCount: lines.length - priced.length,
      withoutCostCount: lines.filter((line) => line.costCents === null).length,
    },
    statements: [...statements].reverse().map((statement) => ({
      asOf: statement.asOf,
      source: statement.source,
      lineCount: statement.lines.length,
      cashCents: statement.cashCents,
    })),
  }
}
