import { normalizeDecimal, valueInCents } from '#/common/decimal'
import type * as schema from '#/database/schema'
import type { StatementLineInputDto } from './dto/positions.dto'
import type { PreviewLineDto } from './dto/statement-preview.dto'
import {
  type PricePoint,
  priceReplaces,
  type Statement,
  valueOn,
} from './valuation'

/** The securities sent on a statement, by ISIN. */
type KnownSecurities = ReadonlyMap<string, schema.SelectSecurity>

type InputLine = Pick<
  StatementLineInputDto,
  'isin' | 'name' | 'quantity' | 'unitCostEur' | 'priceEur'
>

/** What a statement preview compares: the day, its lines, the known ones. */
export interface PreviewInput {
  asOf: string
  lines: readonly InputLine[]
  known: KnownSecurities
}

export function decimalOrNull(text: string | null | undefined): string | null {
  return text === null || text === undefined ? null : normalizeDecimal(text)
}

/** The statement as it would be (lines of known securities only). */
export function afterStatement(
  input: PreviewInput,
  cashCents: number,
): Statement {
  return {
    asOf: input.asOf,
    cashCents,
    lines: input.lines.flatMap((line) => {
      const security = input.known.get(line.isin)
      return security
        ? [
            {
              securityId: security.id,
              quantity: normalizeDecimal(line.quantity),
              unitCostEur: decimalOrNull(line.unitCostEur),
            },
          ]
        : []
    }),
  }
}

/**
 * The prices once the statement's prices of its day are written, never over
 * a manual one: `kept` names the ISINs whose price stays.
 */
export function pricesWithStatement(
  input: PreviewInput,
  prices: ReadonlyMap<string, PricePoint[]>,
) {
  const pricesAfter = new Map(prices)
  const kept = new Set<string>()
  for (const line of input.lines) {
    const security = input.known.get(line.isin)
    const price = decimalOrNull(line.priceEur)
    if (!security || price === null) continue
    const series = [...(pricesAfter.get(security.id) ?? [])]
    const existing = series.find((point) => point.day === input.asOf)
    if (existing && !priceReplaces('statement', existing.source)) {
      kept.add(line.isin)
      continue
    }
    const others = series.filter((point) => point.day !== input.asOf)
    others.push({ day: input.asOf, priceEur: price, source: 'statement' })
    others.sort((a, b) => (a.day < b.day ? -1 : 1))
    pricesAfter.set(security.id, others)
  }
  return { pricesAfter, kept }
}

/** The lines of the statement in force that the new one leaves out. */
export function removedLines(
  input: PreviewInput,
  before: Statement | null,
  securities: ReadonlyMap<string, schema.SelectSecurity>,
): PreviewLineDto[] {
  const isins = input.lines.map((line) => line.isin)
  const sent = new Set(
    [...input.known.values()]
      .filter((security) => isins.includes(security.isin))
      .map((security) => security.id),
  )
  return (before?.lines ?? [])
    .filter((old) => !sent.has(old.securityId))
    .map((old) => {
      const security = securities.get(old.securityId)
      return {
        isin: security?.isin ?? '',
        name: security?.name ?? null,
        status: 'removed' as const,
        quantityBefore: old.quantity,
        quantityAfter: null,
        unitCostBefore: old.unitCostEur,
        unitCostAfter: null,
        priceEur: null,
        priceKept: false,
      }
    })
}

/**
 * The account's value after the statement; new securities are valued from
 * the price sent with them, and the value is unknown when one has none.
 */
export function valueAfterCents(
  input: PreviewInput,
  after: Statement,
  pricesAfter: ReadonlyMap<string, PricePoint[]>,
): number | null {
  const afterValue = valueOn([after], pricesAfter, input.asOf)
  if (afterValue?.valueCents == null) return null
  let cents = BigInt(afterValue.valueCents)
  for (const line of input.lines) {
    if (input.known.has(line.isin)) continue
    const price = decimalOrNull(line.priceEur)
    if (price === null) return null
    cents += valueInCents(normalizeDecimal(line.quantity), price)
  }
  return Number(cents)
}

/** Whether every price sent is already the one of the day (or kept). */
export function pricesUnchanged(
  input: PreviewInput,
  prices: ReadonlyMap<string, PricePoint[]>,
  kept: ReadonlySet<string>,
): boolean {
  return input.lines.every((line) => {
    const security = input.known.get(line.isin)
    const price = decimalOrNull(line.priceEur)
    if (price === null) return true
    if (!security) return false
    const existing = prices
      .get(security.id)
      ?.find((point) => point.day === input.asOf)
    return kept.has(line.isin) || existing?.priceEur === price
  })
}
