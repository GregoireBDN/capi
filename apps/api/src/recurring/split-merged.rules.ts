/**
 * The price an item of a payment intermediary keeps when its series is
 * split by amount (#1832). Pure functions only: no I/O, no logging.
 */

/** A charge of the merged series; `amountCents` is positive. */
export interface MergedCharge {
  date: string
  amountCents: number
}

/**
 * The prices of a merged series, the one its item most likely follows
 * first: those paid at least twice (a rhythm) before those paid once, the
 * latest paid first in each.
 */
export function followedPrices(charges: readonly MergedCharge[]): number[] {
  const prices = new Map<number, { times: number; last: string }>()
  for (const { date, amountCents } of charges) {
    const seen = prices.get(amountCents)
    prices.set(amountCents, {
      times: (seen?.times ?? 0) + 1,
      last: seen && seen.last > date ? seen.last : date,
    })
  }
  return [...prices]
    .sort(
      ([, a], [, b]) =>
        Number(b.times > 1) - Number(a.times > 1) ||
        b.last.localeCompare(a.last),
    )
    .map(([amountCents]) => amountCents)
}
