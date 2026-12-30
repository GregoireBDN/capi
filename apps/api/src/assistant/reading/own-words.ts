import { foldForMatch } from '#/common/fold-for-match'
import { Sentence } from './sentence'
import { isAside } from './sought'

/** What a word of the user's can name: an own row of theirs, or a shop. */
export const OWN_WORD_KINDS = [
  'account',
  'category',
  'envelope',
  'person',
  'shop',
] as const
export type OwnWordKind = (typeof OWN_WORD_KINDS)[number]

/** « La salle » is Basic-Fit: the user said so (#1712). */
export interface OwnWord {
  /** Folded, without its small word: « salle » ({@link ownKey}). */
  readonly said: string
  readonly kind: OwnWordKind
  /** The name itself for a shop. */
  readonly thing: string
}

const SMALL =
  /^(?:(?:a|au|aux|chez|de|du|des|d|l|la|le|les|ma|mon|mes|un|une) )+/

/** What a word is found by: « la salle », « à la salle », « ma salle ». */
export function ownKey(word: string): string | null {
  const said = foldForMatch(word).replace(SMALL, '')
  return said === '' || isAside(said) ? null : said
}

/** Those a question says, the longest first and none inside another. */
export function ownWordsIn(
  sentence: Sentence,
  own: readonly OwnWord[],
): readonly OwnWord[] {
  if (own.length === 0) return own
  const rest = new Sentence(sentence.left)
  return [...own]
    .sort((one, other) => other.said.length - one.said.length)
    .filter(({ said }) => rest.takeWords(said))
}

/** What the user's own words name in a sentence, before any of Capi's. */
export function takeOwn(
  sentence: Sentence,
  own: readonly OwnWord[],
  kinds: readonly OwnWordKind[],
): OwnWord | null {
  return (
    own.find(
      ({ said, kind }) => kinds.includes(kind) && sentence.takeWords(said),
    ) ?? null
  )
}
