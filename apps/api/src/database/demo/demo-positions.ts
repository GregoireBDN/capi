import { inArray } from 'drizzle-orm'
import {
  announcedDividendsTable,
  dividendsTable,
  positionLinesTable,
  positionStatementsTable,
  securitiesTable,
  securityLabelsTable,
  securityPricesTable,
} from '#/database/schema'
import type { DemoDb } from './demo-context'

/**
 * The demo PEA's and compte-titres' lines (#413, #414): synthetic ETFs, one
 * statement per month end, the dividends the compte-titres received.
 */

/** Months of the demo PEA given by its lines (#413). */
export const PEA_STATEMENT_MONTHS = 6
/** Months of the demo compte-titres, all given by its lines (#414). */
export const CTO_STATEMENT_MONTHS = 4

/** Synthetic ETFs: `ZZ…` ISINs (valid check digits, never a real one). */
export const DEMO_SECURITIES = [
  {
    isin: 'ZZ00MSCIWD03',
    name: 'ETF Monde (démo)',
    ticker: 'MOND',
    share: 0.7,
    priceCents: 49_832,
    costRatio: 0.83,
    drift: [-0.03, 0.045],
  },
  {
    isin: 'ZZ00EMMKT008',
    name: 'ETF Émergents (démo)',
    ticker: 'EMER',
    share: 0.18,
    priceCents: 2_607,
    costRatio: 0.93,
    drift: [-0.05, 0.05],
  },
  {
    isin: 'ZZ00STOXX608',
    name: 'ETF Europe 600 (démo)',
    ticker: 'EURO',
    share: 0.11,
    priceCents: 11_246,
    costRatio: 1.06,
    drift: [-0.04, 0.035],
  },
] as const

/** The compte-titres' synthetic ETFs (#414), distributing ones. */
export const CTO_SECURITIES = [
  {
    isin: 'ZZ00SP500DI1',
    name: 'ETF S&P 500 distribuant (démo)',
    ticker: 'SPXD',
    share: 0.62,
    priceCents: 5_418,
    costRatio: 0.88,
    drift: [-0.03, 0.04],
  },
  {
    isin: 'ZZ00DIVWLD08',
    name: 'ETF Dividendes Monde (démo)',
    ticker: 'DIVW',
    share: 0.3,
    priceCents: 3_127,
    costRatio: 1.03,
    drift: [-0.025, 0.03],
  },
] as const

interface DemoSecurity {
  isin: string
  name: string
  ticker: string
  share: number
  priceCents: number
  costRatio: number
  drift: readonly [number, number]
}

/**
 * The compte-titres' dividends (#414): each ETF pays one a quarter, the
 * first in the month of its first statement; amounts are synthetic.
 */
export async function seedDividends(
  db: DemoDb,
  accountId: string,
  days: readonly string[],
): Promise<number> {
  if (days.length === 0) return 0
  const securities = await db
    .select({ id: securitiesTable.id, isin: securitiesTable.isin })
    .from(securitiesTable)
    .where(
      inArray(
        securitiesTable.isin,
        CTO_SECURITIES.map((security) => security.isin),
      ),
    )
  const idOf = new Map(securities.map((row) => [row.isin, row.id]))
  const rows: (typeof dividendsTable.$inferInsert)[] = []
  for (const [i, day] of days.entries()) {
    if (i % 3 !== 0) continue
    const month = day.slice(0, 8)
    rows.push(
      {
        accountId,
        paidOn: `${month}08`,
        amountCents: 2_874 + i * 31,
        securityId: idOf.get(CTO_SECURITIES[0].isin) ?? null,
      },
      {
        accountId,
        paidOn: `${month}19`,
        amountCents: 4_212 + i * 17,
        securityId: idOf.get(CTO_SECURITIES[1].isin) ?? null,
      },
    )
  }
  if (rows.length > 0) await db.insert(dividendsTable).values(rows)
  return rows.length
}

/**
 * The dividends Capi found (#1658), waiting in « À faire »: one on the PEA,
 * one on the compte-titres, far from the typed ones.
 */
export async function seedAnnouncedDividends(
  db: DemoDb,
  days: readonly string[],
): Promise<number> {
  const paid = [
    { isin: DEMO_SECURITIES[2].isin, day: days.at(-1), amountPerShare: '1.24' },
    { isin: CTO_SECURITIES[1].isin, day: days.at(-2), amountPerShare: '0.385' },
  ]
  const securities = await db
    .select({ id: securitiesTable.id, isin: securitiesTable.isin })
    .from(securitiesTable)
    .where(
      inArray(
        securitiesTable.isin,
        paid.map(({ isin }) => isin),
      ),
    )
  const rows = paid.flatMap(({ isin, day, amountPerShare }) => {
    const security = securities.find((row) => row.isin === isin)
    return security && day
      ? [
          {
            securityId: security.id,
            exDay: `${day.slice(0, 8)}03`,
            paidOn: `${day.slice(0, 8)}05`,
            amountPerShare,
            currency: 'EUR',
          },
        ]
      : []
  })
  if (rows.length > 0) await db.insert(announcedDividendsTable).values(rows)
  return rows.length
}

/** Integer cents as an exact euro decimal string (`49832` → `"498.32"`). */
function centsText(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

/** What `revalue` does (`#/positions`): an account's values from its lines. */
export type Revalue = (
  db: DemoDb,
  accountId: string,
  from: string,
  today: string,
) => Promise<number>

interface PositionsOptions {
  accountId: string
  securities: readonly DemoSecurity[]
  days: readonly string[]
  startValueCents: number
  monthlyCents: number
  today: string
  random: { next(): number }
}

interface HeldLine {
  isin: string
  drift: readonly [number, number]
  price: number
  quantity: number
  costCents: number
}

/**
 * A demo account's lines (the PEA #413, the compte-titres #414): one
 * statement per month end, its ETFs at that day's price, the monthly transfer
 * buying more of the first one, the PRU as a weighted average; then its
 * values computed from them (`revalue`, passed in).
 */
export async function seedPositions(
  db: DemoDb,
  options: PositionsOptions,
  revalue: Revalue,
): Promise<{ statements: number; values: number }> {
  if (options.days.length === 0) return { statements: 0, values: 0 }
  const idOf = await securityIds(db, options.securities)
  const held: HeldLine[] = options.securities.map((security) => {
    const budget = Math.round(options.startValueCents * security.share)
    const quantity = Math.max(1, Math.floor(budget / security.priceCents))
    return {
      isin: security.isin,
      drift: security.drift,
      price: security.priceCents as number,
      quantity,
      costCents: Math.round(
        quantity * security.priceCents * security.costRatio,
      ),
    }
  })
  let cash = Math.max(
    0,
    options.startValueCents -
      held.reduce((sum, line) => sum + line.quantity * line.price, 0),
  )
  for (const [i, day] of options.days.entries()) {
    if (i > 0) cash = monthStep(held, { cash, options })
    await writeStatement(db, {
      accountId: options.accountId,
      day,
      cash,
      last: i === options.days.length - 1,
      held,
      idOf,
    })
  }
  const values = await revalue(
    db,
    options.accountId,
    options.days[0],
    options.today,
  )
  return { statements: options.days.length, values }
}

/** The securities' ids, created when missing, each with the user's name (#821). */
async function securityIds(
  db: DemoDb,
  list: readonly DemoSecurity[],
): Promise<Map<string, string>> {
  await db
    .insert(securitiesTable)
    .values(list.map(({ isin, name, ticker }) => ({ isin, name, ticker })))
    .onConflictDoNothing({ target: securitiesTable.isin })
  const securities = await db
    .select({ id: securitiesTable.id, isin: securitiesTable.isin })
    .from(securitiesTable)
    .where(
      inArray(
        securitiesTable.isin,
        list.map((security) => security.isin),
      ),
    )
  const idOf = new Map(securities.map((row) => [row.isin, row.id]))
  // Each user's own name of the securities they hold (#821).
  await db
    .insert(securityLabelsTable)
    .values(
      list.map(({ isin, name }) => ({ securityId: idOf.get(isin)!, name })),
    )
    .onConflictDoNothing()
  return idOf
}

/**
 * A month on: each price drifts, then the month's transfer buys whole units
 * of the first ETF. Returns the cash left.
 */
function monthStep(
  held: HeldLine[],
  { cash, options }: { cash: number; options: PositionsOptions },
): number {
  for (const line of held) {
    const [low, high] = line.drift
    line.price = Math.max(
      100,
      Math.round(line.price * (1 + low + (high - low) * options.random.next())),
    )
  }
  let left = cash + options.monthlyCents
  const first = held[0]
  const bought = Math.floor(left / first.price)
  first.quantity += bought
  first.costCents += bought * first.price
  left -= bought * first.price
  return left
}

/** PRU to the 1/10 000 of a euro, as statements print it. */
function unitCost(line: HeldLine): string {
  const tenThousandths = Math.round((line.costCents * 100) / line.quantity)
  return `${Math.floor(tenThousandths / 10_000)}.${String(tenThousandths % 10_000).padStart(4, '0')}`
}

/** One statement: its lines and the day's prices (each user's own, #821). */
async function writeStatement(
  db: DemoDb,
  s: {
    accountId: string
    day: string
    cash: number
    last: boolean
    held: HeldLine[]
    idOf: Map<string, string>
  },
): Promise<void> {
  const [statement] = await db
    .insert(positionStatementsTable)
    .values({
      accountId: s.accountId,
      asOf: s.day,
      cashCents: s.cash,
      source: s.last ? 'mcp' : 'typed',
    })
    .returning({ id: positionStatementsTable.id })
  await db.insert(positionLinesTable).values(
    s.held.map((line) => ({
      statementId: statement.id,
      securityId: s.idOf.get(line.isin)!,
      quantity: String(line.quantity),
      unitCostEur: unitCost(line),
    })),
  )
  await db
    .insert(securityPricesTable)
    .values(
      s.held.map((line) => ({
        securityId: s.idOf.get(line.isin)!,
        day: s.day,
        priceEur: centsText(line.price),
        source: 'statement' as const,
      })),
    )
    .onConflictDoNothing()
}
