import { sql } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import {
  dayRange,
  exchangeLinesByDay,
  formatQuantity,
  knownAsset,
  parisDayEnd,
  parseQuantity,
  valueDay,
} from '#/crypto'
import { asPriceFeed } from '#/database/price-feed'
import {
  balanceSnapshotsTable,
  cryptoPriceHistoryTable,
  cryptoPricesTable,
} from '#/database/schema'
import { dayIn } from './demo-calendar'
import type { DemoAccounts, DemoContext } from './demo-context'
import type { CryptoRun } from './demo-crypto'

/**
 * Crypto prices and values (#295, #366): today's manual prices, a seeded
 * daily history ending at them (no price API call), and each account's
 * value at the end of every day, as the daily close writes them.
 */

const PRICES: Record<string, string> = {
  bitcoin: '82500.00',
  ethereum: '2950.00',
}
/** The change over 24 hours the Crypto page shows per asset (#295). */
const CHANGES: Record<string, string> = { bitcoin: '2.4', ethereum: '-1.8' }

/** What the cost basis gives (`CryptoCostBasisService`, `cryptoInvestedOn`). */
interface InvestedReader<B> {
  load: () => Promise<B>
  investedOn: (
    basis: B,
    accountId: string,
    day: string,
  ) => { fiatCents: number } | null
}

type Snapshot = typeof balanceSnapshotsTable.$inferInsert

/** Prices, their history and the daily values. Returns how many values. */
export async function seedCryptoValues<B>(
  ctx: DemoContext,
  { accounts, run }: { accounts: DemoAccounts; run: CryptoRun },
  invested: InvestedReader<B>,
): Promise<number> {
  await seedPrices(ctx)
  // Their invested amount is computed on read (#370); today's value is
  // live, never stored.
  const priceDays = dayRange(dayIn(ctx.monthList[0], 5), addDays(ctx.today, -1))
  const dayPrices = await seedPriceHistory(ctx, priceDays)
  const pricesOn = (day: string) =>
    new Map(
      [...dayPrices].map(([assetId, byDay]) => [assetId, byDay.get(day)!]),
    )
  const basis = await invested.load()
  const exchangeLines = exchangeLinesByDay(
    run.movements.map((row) => ({
      ...row,
      occurredAt: row.occurredAt.toISOString(),
    })),
    knownAsset,
    priceDays,
  )
  const points: Snapshot[] = []
  const started = { exchange: false, ledger: false }
  for (const day of priceDays) {
    // The exchange (the euros waiting there included), then the Ledger.
    const exchangeValue = valueDay(exchangeLines.get(day) ?? [], pricesOn(day))
    const fiat =
      invested.investedOn(basis, accounts.exchange.id, day)?.fiatCents ?? 0
    if (
      exchangeValue &&
      (started.exchange || exchangeValue.valueCents + fiat > 0)
    ) {
      started.exchange = true
      points.push({
        accountId: accounts.exchange.id,
        date: day,
        valueCents: exchangeValue.valueCents + fiat,
        source: 'computed',
      })
    }
    const ledgerValue = ledgerValueOn(run, { day, prices: pricesOn(day) })
    if (ledgerValue === null) continue
    if (!started.ledger && ledgerValue === 0) continue
    started.ledger = true
    points.push({
      accountId: accounts.crypto.id,
      date: day,
      valueCents: ledgerValue,
      source: 'computed',
    })
  }
  for (let i = 0; i < points.length; i += 500) {
    await ctx.db.insert(balanceSnapshotsTable).values(points.slice(i, i + 500))
  }
  return points.length
}

/** What the Ledger held at the end of `day`, valued; null when nothing. */
function ledgerValueOn(
  run: CryptoRun,
  { day, prices }: { day: string; prices: Map<string, string> },
): number | null {
  const end = parisDayEnd(day).getTime()
  const held = new Map<string, bigint>()
  for (const row of run.ledgerRows) {
    if ((row.occurredAt as Date).getTime() >= end) continue
    held.set(
      row.assetId!,
      (held.get(row.assetId!) ?? 0n) + parseQuantity(row.quantity as string)!,
    )
  }
  if (held.size === 0) return null
  const value = valueDay(
    [...held].map(([assetId, quantity]) => ({
      assetId,
      quantity: formatQuantity(quantity),
      investedCents: null,
    })),
    prices,
  )
  return value ? value.valueCents : null
}

/** Today's prices, as the price feed would (#821): written with no user named. */
async function seedPrices(ctx: DemoContext): Promise<void> {
  await asPriceFeed(ctx.db, (feed) =>
    feed
      .insert(cryptoPricesTable)
      .values(
        Object.entries(PRICES).map(([assetId, priceEur]) => ({
          assetId,
          priceEur,
          change24hPercent: CHANGES[assetId] ?? null,
          source: 'provider' as const,
          fetchedAt: new Date(),
        })),
      )
      .onConflictDoUpdate({
        target: cryptoPricesTable.assetId,
        set: {
          priceEur: sql`excluded.price_eur`,
          change24hPercent: sql`excluded.change_24h_percent`,
          source: 'provider',
          fetchedAt: new Date(),
        },
      }),
  )
}

/** Daily prices: a random walk back from today's. Prices by asset, by day. */
async function seedPriceHistory(
  ctx: DemoContext,
  priceDays: string[],
): Promise<Map<string, Map<string, string>>> {
  const dayPrices = new Map<string, Map<string, string>>()
  const priceRows: (typeof cryptoPriceHistoryTable.$inferInsert)[] = []
  for (const [assetId, target] of Object.entries(PRICES)) {
    const byDay = new Map<string, string>()
    let cents = Math.round(Number(target) * 100)
    for (const day of [...priceDays].reverse()) {
      const price = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
      byDay.set(day, price)
      priceRows.push({ assetId, day, priceEur: price, source: 'provider' })
      cents = Math.max(
        100,
        Math.round(cents / (0.97 + 0.06 * ctx.random.next())),
      )
    }
    dayPrices.set(assetId, byDay)
  }
  for (let i = 0; i < priceRows.length; i += 500) {
    await asPriceFeed(ctx.db, (feed) =>
      feed
        .insert(cryptoPriceHistoryTable)
        .values(priceRows.slice(i, i + 500))
        .onConflictDoNothing(),
    )
  }
  return dayPrices
}
