import { foldForMatch } from '#/common/fold-for-match'
import { CATEGORY_WORDS } from './category-words'
import { isAside } from './sought'
import type { Sentence } from './sentence'
import { meantFor } from './typos'

/** « Chez Total », « à la Fnac »: what follows is a shop, whatever it is. */
const AT = '(?:chez|a|au|aux|a la|a l|sur)'

/** The words of a name as they are written, and folded. */
function piecesOf(name: string) {
  return name
    .split(/[\s*/]+/)
    .map((written) => ({ written, folded: foldForMatch(written) }))
    .filter(({ folded }) => folded !== '')
}

/** Money words that are shops too: « mes actions », « la banque ». */
const MONEY =
  /^(?:actions?|bourses?|banque|assurances?|credits?|epargne|livrets?|cartes?)$/

const categoryWords = new Set(
  Object.values(CATEGORY_WORDS)
    .flat()
    .flatMap((words) => foldForMatch(words).split(' '))
    .flatMap((word) => [word, `${word}s`]),
)
const common = (folded: string) =>
  isAside(folded) || categoryWords.has(folded) || MONEY.test(folded)

/** Said whole: « uber eats »; « total » alone is no shop, « chez total » is. */
function saidWhole(sentence: Sentence, name: string): boolean {
  const folded = foldForMatch(name)
  if (folded === '') return false
  const said = common(folded)
    ? new RegExp(String.raw`\b${AT} ${folded}\b`)
    : new RegExp(String.raw`\b${folded}\b`)
  return sentence.take(said) !== null
}

/** The start of its name: « sncf » for « SNCF Connect ». */
function saidFirst(sentence: Sentence, name: string): string | null {
  const [first] = piecesOf(name)
  if (!first || first.folded.length < 3 || common(first.folded)) return null
  const said = sentence.left
    .split(' ')
    .find((word) => !common(word) && meantFor(word, first.folded))
  if (!said) return null
  sentence.takeWords(said)
  return first.written
}

/**
 * One of the shops the user has been to, or what they subscribe to: said
 * whole, by its first word, or badly written. What it returns is what
 * their operations are searched with.
 */
export function takeShop(
  sentence: Sentence,
  shops: readonly string[],
): string | null {
  const byLength = [...shops].sort((a, b) => b.length - a.length)
  const whole = byLength.find((name) => saidWhole(sentence, name))
  if (whole) return whole
  for (const name of byLength) {
    const start = saidFirst(sentence, name)
    if (start) return start
  }
  return null
}
