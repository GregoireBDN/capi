import { and, eq, notInArray } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { fitsNumeric, formatDecimal, rescale } from '#/common/decimal'
import type * as schema from '#/database/schema'
import { accountsTable, cryptoHoldingsTable } from '#/database/schema'
import type { CryptoChain } from '#/database/schema/domain-enums'
import { ChainProviderError } from './chain-provider'
import { CHAIN_LABELS, type ChainAsset } from './chains'
import { SECOND_MS } from '#/common/durations'

/**
 * The lines a wallet sync reads and writes, and the small helpers of its
 * failures and waits (#973: split out of `wallet-sync.service.ts`).
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const QUANTITY_SCALE = 18
const QUANTITY_INTEGER_DIGITS = 20

export type SyncFailure = ChainProviderError['reason'] | 'tokens' | 'unexpected'

export interface Line {
  asset: ChainAsset
  chain: CryptoChain
  /** Smallest units (satoshis, wei, token units). */
  units: bigint
  decimals: number
}

/** One merged holding line, its quantity an exact decimal. */
export interface SyncedLine {
  asset: ChainAsset
  chain: CryptoChain
  quantity: string
}

export class TokenLookupError extends Error {
  constructor() {
    super('Token lookup failed')
    this.name = 'TokenLookupError'
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Waits for `work`, or `ms` at most (the work goes on either way); whether
 * it finished in time.
 */
export async function waitAtMost(
  work: Promise<void>,
  ms: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const finished = await Promise.race([
    work.then(() => true),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), ms)
    }),
  ])
  clearTimeout(timer)
  return finished
}

export function seconds(ms: number): number {
  return Math.ceil(ms / SECOND_MS)
}

export function failureReason(error: unknown): SyncFailure {
  if (error instanceof ChainProviderError) return error.reason
  if (error instanceof TokenLookupError) return 'tokens'
  return 'unexpected'
}

/**
 * One line per asset and chain (balances of several keys summed), as exact
 * decimals rounded half to even to the column's 18 places. Empty balances and
 * absurd ones (spam tokens beyond the column's range) are left out.
 */
export function mergeLines(lines: readonly Line[]): SyncedLine[] {
  const merged = new Map<string, Line>()
  for (const line of lines) {
    const key = `${line.chain}|${line.asset.id}`
    const known = merged.get(key)
    if (known && known.decimals === line.decimals) {
      known.units += line.units
    } else if (!known) {
      merged.set(key, { ...line })
    }
  }
  const out = []
  for (const line of merged.values()) {
    if (line.units <= 0n) continue
    const quantity = formatDecimal(
      rescale({ digits: line.units, scale: line.decimals }, QUANTITY_SCALE),
    )
    if (quantity === '0') continue
    if (!fitsNumeric(quantity, QUANTITY_INTEGER_DIGITS, QUANTITY_SCALE))
      continue
    out.push({ asset: line.asset, chain: line.chain, quantity })
  }
  return out
}

/** What one sync writes on its account. */
export interface SyncWrite {
  accountId: string
  rows: readonly SyncedLine[]
  /** Chains that failed: their lines stay as last synced. */
  failed: readonly CryptoChain[]
  now: Date
}

/**
 * Replaces the account's `sync` lines (those of the failed chains kept) and
 * stamps the sync on the account.
 */
export async function replaceSyncLines(
  tx: Tx,
  write: SyncWrite,
): Promise<void> {
  const { accountId, rows, failed, now } = write
  const h = cryptoHoldingsTable
  const kept = failed.map((chain) => CHAIN_LABELS[chain])
  await tx
    .delete(h)
    .where(
      and(
        eq(h.accountId, accountId),
        eq(h.origin, 'sync'),
        kept.length > 0 ? notInArray(h.location, kept) : undefined,
      ),
    )
  if (rows.length > 0) {
    await tx.insert(h).values(
      rows.map((row) => ({
        accountId,
        assetId: row.asset.id,
        symbol: row.asset.symbol,
        name: row.asset.name,
        quantity: row.quantity,
        location: CHAIN_LABELS[row.chain],
        origin: 'sync' as const,
      })),
    )
  }
  await tx
    .update(accountsTable)
    .set({
      cryptoSyncedAt: now,
      cryptoSyncFailedAt: failed.length > 0 ? now : null,
      updatedAt: now,
    })
    .where(eq(accountsTable.id, accountId))
}
