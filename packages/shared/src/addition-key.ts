/**
 * The key that names an addition: the API writes one row per key, so the
 * same addition sent again after a lost answer is written once (#1294).
 * Changed since, it is another addition: under the first key, the API would
 * answer with the row as it was. `added` once it is written: the same
 * expense added again is a second one.
 */
export function createAdditionKey(newKey: () => string) {
  let last: { content: string; key: string } | null = null
  return {
    of(addition: unknown): string {
      const content = JSON.stringify(addition)
      if (last?.content !== content) last = { content, key: newKey() }
      return last.key
    },
    added() {
      last = null
    },
  }
}
