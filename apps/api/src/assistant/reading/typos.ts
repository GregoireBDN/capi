/** From how many letters one typo, then two, are forgiven. */
const ONE_TYPO = 5
const TWO_TYPOS = 7

/** Letters to add, drop, change or swap to go from one word to the other. */
export function typosBetween(a: string, b: string): number {
  let before: number[] = []
  let row = Array.from({ length: b.length + 1 }, (_, at) => at)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1]
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (same ? 0 : 1),
      )
      if (i > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return row[b.length]
}

/** Whether a word was meant for another: « carfour », « essance ». */
export function meantFor(said: string, word: string): boolean {
  if (said === word) return true
  const shortest = Math.min(said.length, word.length)
  if (shortest < ONE_TYPO || said[0] !== word[0]) return false
  const forgiven = shortest >= TWO_TYPOS ? 2 : 1
  if (Math.abs(said.length - word.length) > forgiven) return false
  return typosBetween(said, word) <= forgiven
}
