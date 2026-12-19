import type { ExpectedRepaymentDto } from '#/api/types.gen'

/**
 * What they paid ahead for shared charges not booked yet (#1038), in all,
 * with the day of the first one; null when nothing is.
 */
export function paidAhead(
  expected: readonly ExpectedRepaymentDto[],
): { cents: number; date: string } | null {
  const ahead = expected.filter(
    (item) => item.receivableId === null && item.receivedCents > 0,
  )
  if (ahead.length === 0) return null
  return {
    cents: ahead.reduce((sum, item) => sum + item.receivedCents, 0),
    date: ahead.map((item) => item.date).sort()[0],
  }
}

/** Their shared charges of the month not booked nor paid ahead yet. */
export function toCome(
  expected: readonly ExpectedRepaymentDto[],
): ExpectedRepaymentDto[] {
  return expected.filter(
    (item) =>
      item.receivableId === null && item.expectedCents > item.receivedCents,
  )
}
