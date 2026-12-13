import { and, asc, eq, inArray, isNull, notInArray } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { CryptoPricesService } from '#/crypto/crypto-prices.service'
import * as schema from '#/database/schema'
import {
  cryptoAssetAliasesTable,
  cryptoHoldingsTable,
  cryptoMovementsTable,
} from '#/database/schema'
import { FIAT_TICKERS, knownAsset } from './assets'
import type { AssetMapping, CryptoPreviewRow } from './crypto-import.types'
import { computeHoldings, type HoldingMovement } from './holdings'
import { formatQuantity, parseQuantity } from './quantity'
import type { StoredPurchase } from './purchase-costs'

export type Db = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

const m = cryptoMovementsTable
const aliases = cryptoAssetAliasesTable
const h = cryptoHoldingsTable

/** Unknown tickers looked up with the asset search per preview, at most. */
export const MAX_ASSET_SEARCHES = 10
const CHUNK_SIZE = 500

/** The account's `buy` movements, for a purchase history (#904). */
export async function storedPurchases(
  executor: Executor,
  accountId: string,
): Promise<StoredPurchase[]> {
  const rows = await executor
    .select({
      id: m.id,
      occurredAt: m.occurredAt,
      wallet: m.wallet,
      operation: m.operation,
      asset: m.asset,
      quantity: m.quantity,
      eurCents: m.eurCents,
    })
    .from(m)
    .where(and(eq(m.accountId, accountId), eq(m.kind, 'buy')))
  return rows.map((row) => ({
    ...row,
    occurredAt: row.occurredAt.toISOString().replace('.000Z', 'Z'),
    quantity: formatQuantity(parseQuantity(row.quantity) ?? 0n),
  }))
}

/**
 * Replaces the account's `import` holdings with the sum of its movements.
 * Negative and unmapped assets get no holding; manual and synced lines are
 * left alone.
 */
export async function recomputeHoldings(tx: Tx, accountId: string, now: Date) {
  const movements = await loadMovements(tx, accountId)
  const tickers = [...new Set(movements.map((row) => row.asset))].filter(
    (ticker) => !FIAT_TICKERS.has(ticker),
  )
  const mappings = await knownMappings(tx, tickers)
  const holdings = computeHoldings(movements, resolverOf(mappings))
  const kept = holdings.filter((holding) => holding.status === 'ok')

  await tx.delete(h).where(
    and(
      eq(h.accountId, accountId),
      eq(h.origin, 'import'),
      kept.length > 0
        ? notInArray(
            h.assetId,
            kept.map((holding) => holding.assetId!),
          )
        : undefined,
    ),
  )
  for (const holding of kept) {
    await tx
      .insert(h)
      .values({
        accountId,
        assetId: holding.assetId!,
        symbol: holding.symbol,
        name: holding.name ?? holding.symbol,
        quantity: holding.quantity,
        location: '',
        investedCents: holding.investedCents,
        origin: 'import',
      })
      .onConflictDoUpdate({
        target: [h.accountId, h.assetId, h.location, h.origin],
        set: {
          symbol: holding.symbol,
          name: holding.name ?? holding.symbol,
          quantity: holding.quantity,
          investedCents: holding.investedCents,
          updatedAt: now,
        },
      })
  }
  return {
    holdings,
    mappings,
    unmapped: tickers.filter((ticker) => !mappings.has(ticker)).sort(),
  }
}

export async function loadMovements(
  executor: Executor,
  accountId: string,
): Promise<HoldingMovement[]> {
  const rows = await executor
    .select({
      id: m.id,
      occurredAt: m.occurredAt,
      kind: m.kind,
      asset: m.asset,
      quantity: m.quantity,
      eurCents: m.eurCents,
    })
    .from(m)
    .where(eq(m.accountId, accountId))
    .orderBy(asc(m.occurredAt), asc(m.createdAt), asc(m.dedupeHash))
  return rows.map((row) => ({
    ...row,
    occurredAt: row.occurredAt.toISOString().replace('.000Z', 'Z'),
  }))
}

export async function storedHashes(
  executor: Executor,
  accountId: string,
  hashes: string[],
): Promise<Set<string>> {
  const stored = new Set<string>()
  for (let i = 0; i < hashes.length; i += CHUNK_SIZE) {
    const rows = await executor
      .select({ hash: m.dedupeHash })
      .from(m)
      .where(
        and(
          eq(m.accountId, accountId),
          inArray(m.dedupeHash, hashes.slice(i, i + CHUNK_SIZE)),
        ),
      )
    for (const row of rows) stored.add(row.hash)
  }
  return stored
}

/** Built-in table, then saved aliases. */
export async function knownMappings(
  executor: Executor,
  tickers: string[],
): Promise<Map<string, AssetMapping>> {
  const mappings = new Map<string, AssetMapping>()
  const rest: string[] = []
  for (const ticker of tickers) {
    const known = knownAsset(ticker)
    if (known) mappings.set(ticker, known)
    else rest.push(ticker)
  }
  if (rest.length > 0) {
    const rows = await executor
      .select()
      .from(aliases)
      .where(inArray(aliases.ticker, rest))
    for (const row of rows) {
      mappings.set(row.ticker, {
        ticker: row.ticker,
        assetId: row.assetId,
        symbol: row.symbol,
        name: row.name,
      })
    }
  }
  return mappings
}

/**
 * Built-in table, saved aliases, then the asset search for the remaining
 * tickers (at most `MAX_ASSET_SEARCHES`; only the ticker is sent): the
 * best-ranked asset whose symbol is exactly the ticker.
 */
export async function resolveTickers(
  executor: Executor,
  prices: Pick<CryptoPricesService, 'search'>,
  tickers: string[],
): Promise<Map<string, AssetMapping>> {
  const mappings = await knownMappings(executor, tickers)
  const missing = tickers
    .filter((ticker) => !mappings.has(ticker))
    .sort()
    .slice(0, MAX_ASSET_SEARCHES)
  for (const ticker of missing) {
    const results = await prices.search(ticker)
    const best = results
      .filter((asset) => asset.symbol.toUpperCase() === ticker)
      .sort(
        (a, b) =>
          (a.rank ?? Number.MAX_SAFE_INTEGER) -
          (b.rank ?? Number.MAX_SAFE_INTEGER),
      )[0]
    if (best) {
      mappings.set(ticker, {
        ticker,
        assetId: best.id,
        symbol: best.symbol.toUpperCase().slice(0, 20),
        name: best.name.slice(0, 100),
      })
    }
  }
  return mappings
}

export async function saveAliases(tx: Tx, mappings: AssetMapping[]) {
  for (const mapping of mappings) {
    await tx
      .insert(aliases)
      .values(mapping)
      // The user's own (#821): never another user's ticker.
      .onConflictDoUpdate({
        target: [aliases.userId, aliases.ticker],
        set: {
          assetId: mapping.assetId,
          symbol: mapping.symbol,
          name: mapping.name,
          updatedAt: new Date(),
        },
      })
  }
}

/** Tickers of the account's movements without a price id. */
export async function unmappedTickers(
  executor: Executor,
  accountId: string,
): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ asset: m.asset })
    .from(m)
    .where(and(eq(m.accountId, accountId), isNull(m.assetId)))
  const tickers = rows
    .map((row) => row.asset)
    .filter((ticker) => !FIAT_TICKERS.has(ticker))
  const mappings = await knownMappings(executor, tickers)
  return tickers.filter((ticker) => !mappings.has(ticker)).sort()
}

export function resolverOf(mappings: Map<string, AssetMapping>) {
  return (ticker: string) => mappings.get(ticker) ?? null
}

/**
 * Writes an import's new rows (a row stored since the preview by another
 * import is skipped) and returns the ids written.
 */
export async function insertMovements(
  tx: Tx,
  current: { id: string; accountId: string },
  fresh: readonly CryptoPreviewRow[],
): Promise<string[]> {
  const ids: string[] = []
  for (let i = 0; i < fresh.length; i += CHUNK_SIZE) {
    const written = await tx
      .insert(m)
      .values(
        fresh.slice(i, i + CHUNK_SIZE).map((row) => ({
          accountId: current.accountId,
          importId: current.id,
          occurredAt: new Date(row.occurredAt),
          wallet: row.wallet,
          operation: row.operation,
          kind: row.kind,
          asset: row.asset,
          quantity: row.quantity,
          eurCents: row.eurCents,
          sourceRef: row.sourceRef,
          txHashDigest: row.txHashDigest ?? null,
          dedupeHash: row.dedupeHash,
        })),
      )
      .onConflictDoNothing({ target: [m.accountId, m.dedupeHash] })
      .returning({ id: m.id })
    ids.push(...written.map((row) => row.id))
  }
  return ids
}
