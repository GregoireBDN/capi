/** The sum of `flows` up to each of `times` (sorted), included. */
export function cumulativeAt(
  times: readonly number[],
  flows: readonly { at: number; units: bigint }[],
): bigint[] {
  const sorted = [...flows].sort((a, b) => a.at - b.at)
  const sums: bigint[] = []
  let sum = 0n
  let next = 0
  for (const time of times) {
    while (next < sorted.length && sorted[next].at <= time) {
      sum += sorted[next].units
      next++
    }
    sums.push(sum)
  }
  return sums
}
