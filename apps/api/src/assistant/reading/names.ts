import { foldForMatch } from '#/common/fold-for-match'
import { isAside } from './sought'

/** Something the user named: a category, an account, a person… */
export interface Named {
  readonly id: string
  readonly name: string
  /** Other words for it: « resto » for « Restaurants & cafés ». */
  readonly also?: readonly string[]
}

/** Too common in a name to recognise it alone. */
const EMPTY = new Set(
  'a au aux chez compte d de des du en et l la le les mon ma mes un une'.split(
    ' ',
  ),
)
/** From how many letters one typo, then two, are forgiven. */
const ONE_TYPO = 5
const TWO_TYPOS = 9

/** « courses » and « course » are the same word. */
const singular = (word: string) =>
  word.length > 3 ? word.replace(/[sx]$/, '') : word

const wordsOf = (text: string) => foldForMatch(text).split(' ').map(singular)

/** Letters to add, drop or change to go from one word to the other. */
function typos(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    row = next
  }
  return row[b.length]
}

function sameWord(said: string, known: string): boolean {
  if (said === known) return true
  if (isAside(said)) return false
  const shortest = Math.min(said.length, known.length)
  if (shortest < ONE_TYPO || said[0] !== known[0]) return false
  if (Math.abs(said.length - known.length) > 2) return false
  return typos(said, known) <= (shortest >= TWO_TYPOS ? 2 : 1)
}

/** How much of a name the sentence says, in letters; 0 when not enough. */
function lettersSaid(said: readonly string[], name: string): number {
  const words = wordsOf(name).filter((word) => word && !EMPTY.has(word))
  const found = words.filter((word) =>
    said.some((other) => sameWord(other, word)),
  )
  // « livret » says « Livret A »; « à deux » does not say « Budget à deux ».
  if (found.length * 2 < words.length) return 0
  // « mes revenus » does not say « Autres revenus ».
  if (found.length < words.length && found.every(isAside)) return 0
  return found.reduce((letters, word) => letters + word.length, 0)
}

/**
 * The one of `known` a sentence names, the longest match first; `null` when
 * it names none, or two as well as each other (« livret » with two of them).
 */
export function readName<T extends Named>(
  question: string,
  known: readonly T[],
): T | null {
  const said = wordsOf(question)
  let best: T | null = null
  let most = 0
  let tied = false
  for (const one of known) {
    const letters = Math.max(
      ...[one.name, ...(one.also ?? [])].map((name) => lettersSaid(said, name)),
    )
    if (letters === 0 || letters < most) continue
    tied = letters === most
    most = letters
    best = one
  }
  return tied ? null : best
}
