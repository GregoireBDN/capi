import type { RecurringAmountType } from '#/database/schema/domain-enums'
import type { Occurrence } from './detect-types'

// --- Amounts ----------------------------------------------------------------

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

/** Two amounts are the same price within ±1 % or ±1 €. */
function samePrice(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(100, Math.round(Math.max(a, b) * 0.01))
}

interface AmountAnalysis {
  amountType: RecurringAmountType
  typicalAmountCents: number
  previousAmountCents: number | null
  priceChangedOn: string | null
  spread: number
  stability: number
}

/** Consecutive occurrences at the same price. */
function priceSegments(run: readonly Occurrence[]): Occurrence[][] {
  const segments: Occurrence[][] = []
  for (const occurrence of run) {
    const current = segments.at(-1)
    if (current && samePrice(current[0].amountCents, occurrence.amountCents)) {
      current.push(occurrence)
    } else {
      segments.push([occurrence])
    }
  }
  return segments
}

/** Charges in a row at one price that make it a settled price. */
const SETTLED_CHARGES = 3
/** Lowest stability of a series whose price is settled. */
const SETTLED_STABILITY = 0.7

/**
 * Whether the price changed at most twice, each intermediate price charged
 * at least twice (a price increase). The first segment may be cut short by
 * the start of the history.
 */
function changesByStep(segments: readonly Occurrence[][]): boolean {
  return (
    segments.length <= 3 && segments.slice(1, -1).every((s) => s.length >= 2)
  )
}

/**
 * Whether the latest charge is at a settled price, or the first ones after
 * one (a new price), whatever came before (#1839): an energy plan revised
 * every year, or one odd bill between two prices.
 */
function settled(segments: readonly Occurrence[][]): boolean {
  return segments.slice(-2).some((s) => s.length >= SETTLED_CHARGES)
}

/**
 * The charges at the price before the current one: an odd bill in between
 * is no price, and back at the same price after it, nothing changed.
 */
function priceBefore(
  segments: readonly Occurrence[][],
): Occurrence[] | undefined {
  if (segments.length <= 2) return segments.at(-2)
  const before = segments
    .slice(0, -1)
    .filter((s) => s.length >= 2)
    .at(-1)
  const [current] = segments.at(-1)!
  return before && samePrice(before[0].amountCents, current.amountCents)
    ? undefined
    : before
}

/**
 * Fixed when every amount is the same price, when the price changed by
 * step or when it is settled now; variable otherwise. A fixed series is at
 * its latest price, a variable one at the median of its recent amounts.
 */
export function analyzeAmounts(run: readonly Occurrence[]): AmountAnalysis {
  const amounts = run.map((o) => o.amountCents)
  const all = median(amounts)
  const spread =
    all === 0 ? 0 : median(amounts.map((a) => Math.abs(a - all))) / all
  const segments = priceSegments(run)
  if (changesByStep(segments) || settled(segments)) {
    const current = segments.at(-1)!
    const previous = priceBefore(segments)
    return {
      amountType: 'fixed',
      typicalAmountCents: median(current.map((o) => o.amountCents)),
      previousAmountCents: previous
        ? median(previous.map((o) => o.amountCents))
        : null,
      priceChangedOn: previous ? current[0].date : null,
      spread,
      stability: Math.max(SETTLED_STABILITY, 1 - 0.05 * (segments.length - 1)),
    }
  }
  const recent = amounts.slice(-12)
  return {
    amountType: 'variable',
    typicalAmountCents: median(recent),
    previousAmountCents: null,
    priceChangedOn: null,
    spread,
    stability: Math.max(0, Math.min(1, 0.95 - 1.5 * spread)),
  }
}
