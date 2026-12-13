import type {
  CryptoMovementKind,
  CryptoMovementResolution,
} from '#/database/schema/domain-enums'
import { FIAT_TICKERS } from '#/crypto/imports/assets'
import { divideHalfEven } from '#/common/decimal'

/** The pools, movements and steps of the cost replay (`cost-basis.ts`, #373). */

/** Units of 10^-18 in one. */
export const ONE = 10n ** 18n

export type CostAccountSource = 'exchange' | 'wallet' | 'manual'

export interface CostAccount {
  id: string
  source: CostAccountSource
  /**
   * A wallet's or manual account's last complete read (epoch ms), even an
   * empty one: a link to the account alone carries no cost after its first
   * read.
   */
  observedAt?: number | null
}

/**
 * How much smaller than what was sent an arrival may be and still be the
 * same coins, the rest a network fee paid in coins: 5 %.
 */
export const FEE_TOLERANCE_PERCENT = 5n

/** Whether `received` is `sent` less a network fee. */
export function withinFee(sent: bigint, received: bigint): boolean {
  return (
    received <= sent && received * 100n >= sent * (100n - FEE_TOLERANCE_PERCENT)
  )
}

export interface CostMovement {
  id: string
  accountId: string
  /** Epoch milliseconds. */
  at: number
  kind: CryptoMovementKind
  /** Ticker as exported (`EUR`, `RNDR`) or the observed asset's symbol. */
  asset: string
  /**
   * Price id: an observed movement's own, an export line's from its ticker;
   * null when unknown (an unmapped ticker, fiat).
   */
  assetId: string | null
  /** Signed, units of 10^-18. */
  quantity: bigint
  eurCents: number | null
  /** Observed movements: the previous read (epoch ms); null on an opening. */
  observedSince: number | null
  counterpartAccountId: string | null
  resolution: CryptoMovementResolution | null
  /** Cost the owner gave (`bought`, `gift`). */
  costCents: number | null
}

export interface CostLink {
  outId: string
  inId: string
}

/** What part of a quantity moved, with its cost. */
export interface Carried {
  /** Units of 10^-18 (positive). */
  quantity: bigint
  costCents: bigint
  /** Part of `quantity` whose cost is unknown. */
  unknownQuantity: bigint
}

export interface PoolState {
  assetId: string
  /** Exact decimal strings. */
  quantity: string
  /** Cost of the coins whose cost is known. */
  costCents: number
  unknownQuantity: string
}

export interface InvestedStep {
  /** Epoch ms of the movement that set it. */
  at: number
  /** Cost of the coins held whose cost is known, plus the euros waiting. */
  investedCents: number
  /** Euros waiting on the exchange (part of `investedCents`). */
  fiatCents: number
  /** Coins held whose cost is unknown, per price id (decimal strings). */
  unknown: { assetId: string; quantity: string }[]
}

export interface RealisedGain {
  accountId: string
  movementId: string
  at: number
  assetId: string | null
  proceedsCents: number
  /** Cost of the coins sold whose cost is known. */
  costCents: number
  /**
   * Proceeds of the known part minus its cost; null when the cost of every
   * coin sold is unknown.
   */
  gainCents: number | null
  /** Coins sold whose cost was unknown (decimal string). */
  unknownQuantity: string
}

export interface CostBasis {
  /** Per account, the steps of its invested amount, oldest first. */
  steps: Map<string, InvestedStep[]>
  /** Per account, its pools per price id at the end. */
  pools: Map<string, PoolState[]>
  gains: RealisedGain[]
  /**
   * What each departure or arrival moved, at its own quantity: a
   * withdrawal's cost, what a linked arrival received.
   */
  movementCosts: Map<string, Carried>
  /** Opening movement → the part of it whose cost the replay can't know. */
  openingUnknown: Map<string, bigint>
}

export interface Pool {
  quantity: bigint
  cost: bigint
  unknown: bigint
}

export const OBSERVED: readonly CryptoMovementKind[] = [
  'observed_in',
  'observed_out',
]

export function isObserved(kind: CryptoMovementKind): boolean {
  return OBSERVED.includes(kind)
}

/** An observed arrival with no previous read: the account's opening. */
export function isOpening(movement: {
  kind: CryptoMovementKind
  observedSince: number | null
}): boolean {
  return movement.kind === 'observed_in' && movement.observedSince === null
}

export function abs(value: bigint): bigint {
  return value < 0n ? -value : value
}

export function scale(
  value: bigint,
  numerator: bigint,
  denominator: bigint,
): bigint {
  if (denominator === 0n) return 0n
  return divideHalfEven(value * numerator, denominator)
}

export class Pools {
  private readonly byKey = new Map<string, Pool>()
  private readonly keysOf = new Map<string, Set<string>>()

  get(accountId: string, key: string): Pool {
    const id = `${accountId}|${key}`
    let pool = this.byKey.get(id)
    if (!pool) {
      pool = { quantity: 0n, cost: 0n, unknown: 0n }
      this.byKey.set(id, pool)
      const keys = this.keysOf.get(accountId) ?? new Set<string>()
      keys.add(key)
      this.keysOf.set(accountId, keys)
    }
    return pool
  }

  /** Takes `quantity` out at average cost; a shortfall leaves of unknown cost. */
  take(accountId: string, key: string, quantity: bigint): Carried {
    const pool = this.get(accountId, key)
    if (quantity <= 0n)
      return { quantity: 0n, costCents: 0n, unknownQuantity: 0n }
    if (pool.quantity <= 0n) {
      return { quantity, costCents: 0n, unknownQuantity: quantity }
    }
    if (quantity >= pool.quantity) {
      const carried = {
        quantity,
        costCents: pool.cost,
        unknownQuantity: pool.unknown + (quantity - pool.quantity),
      }
      pool.quantity = 0n
      pool.cost = 0n
      pool.unknown = 0n
      return carried
    }
    const costCents = scale(pool.cost, quantity, pool.quantity)
    const unknownQuantity = scale(pool.unknown, quantity, pool.quantity)
    pool.quantity -= quantity
    pool.cost -= costCents
    pool.unknown -= unknownQuantity
    return { quantity, costCents, unknownQuantity }
  }

  add(accountId: string, key: string, carried: Carried): void {
    const pool = this.get(accountId, key)
    pool.quantity += carried.quantity
    pool.cost += carried.costCents
    pool.unknown += carried.unknownQuantity
    if (pool.unknown > pool.quantity) pool.unknown = pool.quantity
  }

  /** A quantity change that keeps the cost (a ticker migration). */
  adjust(accountId: string, key: string, delta: bigint): void {
    const pool = this.get(accountId, key)
    pool.quantity += delta
    if (pool.quantity <= 0n) {
      pool.quantity = 0n
      pool.cost = 0n
      pool.unknown = 0n
    } else if (pool.unknown > pool.quantity) {
      pool.unknown = pool.quantity
    }
  }

  /** The account's pools, by key. */
  entries(accountId: string): [string, Pool][] {
    const keys = this.keysOf.get(accountId) ?? new Set<string>()
    return [...keys].map((key) => [key, this.get(accountId, key)])
  }
}

/** The pool key of a movement: its price id, else its ticker. */
export function keyOf(movement: CostMovement): string {
  return movement.assetId ?? `?${movement.asset}`
}

export function isFiat(movement: CostMovement): boolean {
  return FIAT_TICKERS.has(movement.asset.toUpperCase())
}

/** Received coins: `quantity` at `carried`'s cost, its unknown part scaled. */
export function arriving(carried: Carried, quantity: bigint): Carried {
  if (carried.quantity === 0n) {
    return { quantity, costCents: 0n, unknownQuantity: quantity }
  }
  const unknown = scale(carried.unknownQuantity, quantity, carried.quantity)
  return {
    quantity,
    costCents: carried.costCents,
    unknownQuantity: unknown > quantity ? quantity : unknown,
  }
}

export type Unit =
  | { type: 'group'; at: number; order: number; movements: CostMovement[] }
  | { type: 'observed'; at: number; order: number; movement: CostMovement }
  | { type: 'link_out'; at: number; order: number; link: CostLink }
  | { type: 'link_in'; at: number; order: number; link: CostLink }

export const UNIT_RANK: Record<Unit['type'], number> = {
  group: 0,
  observed: 0,
  link_out: 1,
  link_in: 2,
}

/** Exact decimal × 10^18 → `bigint` (for callers holding decimal strings). */
export function toUnits(quantity: string): bigint {
  const negative = quantity.startsWith('-')
  const text = negative ? quantity.slice(1) : quantity
  const [integer, fraction = ''] = text.split('.')
  const units =
    BigInt(integer || '0') * ONE +
    BigInt((fraction + '0'.repeat(18)).slice(0, 18))
  return negative ? -units : units
}
