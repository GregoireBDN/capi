import type { CryptoMovementKind } from '#/database/schema/domain-enums'

/*
 * One operation on an exchange is the lines of one second. A Binance export
 * can write the two legs of a « Binance Convert » (or of a trade) a second
 * apart (#900): the coin received at `hh:mm:08`, the coin given at
 * `hh:mm:09`. Read as two operations, the cost leaves with the coin given
 * and the coin received comes in of unknown cost.
 *
 * `joinShiftedLegs` puts such a pair back together: two neighbouring
 * operations of one account, at most `SHIFTED_LEG_MS` apart, each a lone
 * leg (only convert lines, or only buy and sell lines, all in or all out,
 * fees and moves between the exchange's own wallets aside), one in and one
 * out, of the same family (a convert with a convert, a trade with a trade),
 * on different tickers. Only the very next operation can complete a leg, and
 * each leg joins once: two converts a few seconds apart, each with both its
 * legs, are never merged.
 *
 * Pure: reads the movements on every replay, so an export already imported
 * is read right without a re-import.
 */

/** How far apart the two legs of one operation may be. */
export const SHIFTED_LEG_MS = 2_000

const LEG_KINDS: ReadonlySet<CryptoMovementKind> = new Set([
  'convert',
  'buy',
  'sell',
])
const ASIDE_KINDS: ReadonlySet<CryptoMovementKind> = new Set([
  'fee',
  'transfer_internal',
])

export interface LegView {
  kind: CryptoMovementKind
  asset: string
  /** Signed: only its sign is read. */
  quantity: bigint
}

export interface TimedGroup<T> {
  /** Epoch ms. */
  at: number
  lines: T[]
}

interface Leg {
  direction: 1 | -1
  family: 'convert' | 'trade'
  tickers: Set<string>
}

function legOf<T>(lines: readonly T[], view: (line: T) => LegView) {
  let direction: 1 | -1 | null = null
  let family: Leg['family'] | null = null
  const tickers = new Set<string>()
  for (const line of lines) {
    const { kind, asset, quantity } = view(line)
    if (ASIDE_KINDS.has(kind)) continue
    if (!LEG_KINDS.has(kind) || quantity === 0n) return null
    const sign = quantity > 0n ? 1 : -1
    if (direction !== null && sign !== direction) return null
    const lineFamily = kind === 'convert' ? 'convert' : 'trade'
    if (family !== null && lineFamily !== family) return null
    direction = sign
    family = lineFamily
    tickers.add(asset.toUpperCase())
  }
  return direction === null || family === null
    ? null
    : ({ direction, family, tickers } satisfies Leg)
}

/**
 * The groups of one account, oldest first, with each shifted pair merged
 * into the earlier one (its `at`). Groups must be one account's, sorted by
 * `at`.
 */
export function joinShiftedLegs<T>(
  groups: readonly TimedGroup<T>[],
  view: (line: T) => LegView,
): TimedGroup<T>[] {
  const result: TimedGroup<T>[] = []
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index]
    const next = groups[index + 1]
    if (next && next.at - group.at <= SHIFTED_LEG_MS) {
      const first = legOf(group.lines, view)
      const second = first && legOf(next.lines, view)
      if (
        first &&
        second &&
        first.direction !== second.direction &&
        first.family === second.family &&
        ![...first.tickers].some((ticker) => second.tickers.has(ticker))
      ) {
        result.push({ at: group.at, lines: [...group.lines, ...next.lines] })
        index++
        continue
      }
    }
    result.push({ at: group.at, lines: [...group.lines] })
  }
  return result
}
