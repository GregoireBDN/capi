/**
 * Balance at the end of a day, from that day's transactions in any order
 * (the database keeps no order within a day). The last row is the one whose
 * balance is not the starting balance (`balance - amount`) of another row.
 * Returns null when the rows do not tell (e.g. they do not chain).
 */
export function endOfDayBalance(
  rows: { amountCents: number; balanceAfterCents: number }[],
): number | null {
  const distinct = new Set(rows.map((r) => r.balanceAfterCents))
  if (distinct.size === 1) return rows[0].balanceAfterCents

  const finals = new Set<number>()
  rows.forEach((row, i) => {
    const continued = rows.some(
      (other, j) =>
        j !== i &&
        other.balanceAfterCents - other.amountCents === row.balanceAfterCents,
    )
    if (!continued) finals.add(row.balanceAfterCents)
  })
  return finals.size === 1 ? [...finals][0] : null
}
