import { BadRequestException } from '@nestjs/common'
import { inArray, sql } from 'drizzle-orm'
import { normalizeDecimal } from '#/common/decimal'
import type * as schema from '#/database/schema'
import { securitiesTable, securityPricesTable } from '#/database/schema'
import type { StatementLineInputDto } from './dto/positions.dto'
import {
  accountsHolding,
  addSecurity,
  type Executor,
  nameSecurity,
  revalue,
  selectSecurities,
} from './positions.repository'
import { decimalOrNull } from './statement-preview'

/** A line about to be written: its security resolved, decimals canonical. */
export interface ResolvedLine {
  securityId: string
  quantity: string
  unitCostEur: string | null
  priceEur: string | null
}

interface ManualPrice {
  securityId: string
  priceEur: string
}

export async function securitiesByIsin(
  executor: Executor,
  isins: readonly string[],
) {
  if (isins.length === 0) return new Map<string, schema.SelectSecurity>()
  const rows = await selectSecurities(
    executor,
    inArray(securitiesTable.isin, [...isins]),
  )
  return new Map(rows.map((row) => [row.isin, row]))
}

/**
 * The lines' securities, created when unknown (a name is then required).
 * A name sent becomes the user's own name for it (#821): the shared
 * security is never renamed, and the user's other figures only change.
 */
export async function resolveLines(
  tx: Executor,
  lines: readonly Pick<
    StatementLineInputDto,
    'isin' | 'name' | 'quantity' | 'unitCostEur' | 'priceEur'
  >[],
): Promise<ResolvedLine[]> {
  const known = await securitiesByIsin(
    tx,
    lines.map((line) => line.isin),
  )
  const resolved: ResolvedLine[] = []
  for (const line of lines) {
    let security = known.get(line.isin)
    if (!security) {
      if (!line.name) {
        throw new BadRequestException(
          `Unknown security ${line.isin}: its name is required`,
        )
      }
      const id = await addSecurity(tx, line.isin, line.name)
      security = {
        id,
        isin: line.isin,
        name: line.name,
      } as schema.SelectSecurity
    }
    await nameSecurity(tx, security.id, line.name ?? security.name, !!line.name)
    resolved.push({
      securityId: security.id,
      quantity: normalizeDecimal(line.quantity),
      unitCostEur: decimalOrNull(line.unitCostEur),
      priceEur: decimalOrNull(line.priceEur),
    })
  }
  return resolved
}

/** The statement's prices of its day, never over a manual one. */
export async function writeStatementPrices(
  tx: Executor,
  day: string,
  lines: readonly ResolvedLine[],
) {
  const priced = lines.filter((line) => line.priceEur !== null)
  if (priced.length === 0) return
  const p = securityPricesTable
  await tx
    .insert(p)
    .values(
      priced.map((line) => ({
        securityId: line.securityId,
        day,
        priceEur: line.priceEur!,
        source: 'statement' as const,
      })),
    )
    .onConflictDoUpdate({
      target: [p.userId, p.securityId, p.day],
      set: { priceEur: sql`excluded.price_eur`, source: 'statement' },
      setWhere: sql`${p.source} <> 'manual'`,
    })
}

/**
 * Prices the user typed for a day, over any other source of that day: every
 * account of theirs holding one of the securities is valued again from it,
 * once however many it holds.
 */
export async function pricesByHand(
  tx: Executor,
  prices: readonly ManualPrice[],
  { day, today }: { day: string; today: string },
) {
  if (prices.length === 0) return
  const p = securityPricesTable
  await tx
    .insert(p)
    .values(
      prices.map(({ securityId, priceEur }) => ({
        securityId,
        day,
        priceEur: normalizeDecimal(priceEur),
        source: 'manual' as const,
      })),
    )
    .onConflictDoUpdate({
      target: [p.userId, p.securityId, p.day],
      set: { priceEur: sql`excluded.price_eur`, source: 'manual' },
    })
  const holding = await accountsHolding(
    tx,
    prices.map(({ securityId }) => securityId),
  )
  for (const accountId of holding) await revalue(tx, accountId, day, today)
}

export function assertNotFuture(day: string, today: string) {
  if (day > today) throw new BadRequestException(`Date ${day} is in the future`)
}

export function assertNoDuplicate(lines: readonly { isin: string }[]) {
  const isins = lines.map((line) => line.isin)
  const duplicate = isins.find((isin, i) => isins.indexOf(isin) !== i)
  if (duplicate !== undefined) {
    throw new BadRequestException(`Duplicate line ${duplicate}`)
  }
}
