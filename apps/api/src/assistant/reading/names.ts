import { foldForMatch } from '#/common/fold-for-match'
import { isAside } from './sought'
import { isKnownWord } from './spelling'
import { meantFor } from './typos'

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
/** « courses » and « course » are the same word. */
const singular = (word: string) =>
  word.length > 3 ? word.replace(/[sx]$/, '') : word

/** The words of a text, in the singular. */
export const wordsOf = (text: string) =>
  foldForMatch(text).split(' ').map(singular)

/** A word Capi knows is no typo: « virement » is not « vêtement ». */
export const sameWord = (said: string, known: string): boolean =>
  said === known || (!isKnownWord(said) && meantFor(said, known))

/** How much of a name the sentence says, in letters; 0 when not enough. */
export function lettersSaid(said: readonly string[], name: string): number {
  const words = wordsOf(name).filter((word) => word && !EMPTY.has(word))
  // « Compte » alone names nothing: every question may say it.
  if (words.length === 0) return 0
  const found = words.filter((word) =>
    said.some((other) => sameWord(other, word)),
  )
  // « livret » says « Livret A »; « à deux » does not say « Budget à deux ».
  if (found.length * 2 < words.length) return 0
  // « mes revenus » does not say « Autres revenus ».
  if (found.length < words.length && found.every(isAside)) return 0
  const letters = found.reduce((sum, word) => sum + word.length, 0)
  // As many letters: « aides » says « Aides » before « Aide familiale ».
  return letters + (0.5 * found.length) / words.length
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
