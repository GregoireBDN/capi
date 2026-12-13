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
export function samePrice(a: number, b: number): boolean {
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

/**
 * Fixed when every amount is the same price, or when the price changed at
 * most twice and each intermediate price was charged at least twice (a price
 * increase); variable otherwise.
 */
export function analyzeAmounts(run: readonly Occurrence[]): AmountAnalysis {
  const amounts = run.map((o) => o.amountCents)
  const all = median(amounts)
  const spread =
    all === 0 ? 0 : median(amounts.map((a) => Math.abs(a - all))) / all
  const segments = priceSegments(run)
  // The first segment may be cut short by the start of the history.
  const steps =
    segments.length <= 3 && segments.slice(1, -1).every((s) => s.length >= 2)
  if (segments.length === 1 || steps) {
    const current = segments.at(-1)!
    const previous = segments.at(-2)
    return {
      amountType: 'fixed',
      typicalAmountCents: median(current.map((o) => o.amountCents)),
      previousAmountCents: previous
        ? median(previous.map((o) => o.amountCents))
        : null,
      priceChangedOn: previous ? current[0].date : null,
      spread,
      stability: 1 - 0.05 * (segments.length - 1),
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
