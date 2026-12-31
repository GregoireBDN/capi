import { foldForMatch } from '#/common/fold-for-match'
import { EXAMPLE_PHRASES } from '../phrases'
import { CATEGORY_WORDS, WIDER_WORDS } from './category-words'
import { ASIDE_WORDS } from './sought'
import { meantFor, typosBetween } from './typos'

/** What a message to a friend writes shorter, in folded words. */
const SHORT: readonly (readonly [RegExp, string])[] = [
  // « Cb il me reste » asks how much, « ma cb » is a card.
  [
    /^(?:cb|kb|cmb|cbn)(?= (?:j|je|il|on|de|d|y|ca|me|chez|en|sur)\b)/,
    'combien',
  ],
  [/\b(?:kb|cmb|cbn|cmbien|combi1|kombien)\b/g, 'combien'],
  [/\bg\b/g, 'j ai'],
  [/\bjai\b/g, 'j ai'],
  [/\bya\b/g, 'y a'],
  [/\b(?:koi|kwa)\b/g, 'quoi'],
  [/\bc (?=quoi|quand|combien|ou\b)/g, 'c est '],
  [/\bkels?\b/g, 'quel'],
  [/\bkelles?\b/g, 'quelle'],
  [/\bki\b/g, 'qui'],
  [/\bke\b/g, 'que'],
  [/\b(?:keske|kesk|qqch)\b/g, 'qu est ce que'],
  [
    /\b(dernier|derniers|ce|du|par|le|chaque|\d+) mois?(?= (?:dernier|ci|ou|d avant|passe)\b|$)/g,
    '$1 mois',
  ],
  [/\b(ce|le|du|par|dernier) moi\b/g, '$1 mois'],
  [/\b(?:semaien|semain|smaine|sem)\b/g, 'semaine'],
  [/\btt\b/g, 'tout'],
  [/\bnb\b/g, 'nombre'],
  [/\bnbre\b/g, 'nombre'],
  [/\bmtn\b/g, 'maintenant'],
  [/\b(?:ajd|auj|aujourdhui)\b/g, 'aujourd hui'],
  [/\b(?:we|wk|weekend)\b/g, 'week end'],
  [/\babos?\b/g, 'abonnements'],
  [/\bsorties? d argent\b/g, 'depenses'],
  // « J’ai payé » is no salary, « ma paye » is.
  [
    /\b(ma|mes|la|une|ta)( derniere?s?| prochaines?)? pa[iy]es?\b/g,
    '$1$2 salaire',
  ],
  [/\b(j ai(?: deja)?) ete payee?\b/g, '$1 recu mon salaire'],
  // « Bilan de santé financier »: nothing a doctor is paid for.
  [/\bsante financiere?\b/g, 'situation financiere'],
  [/\bvs\b/g, 'versus'],
  [/\bds\b/g, 'dans'],
  [/\bpr\b/g, 'pour'],
  [/\bmoy\b/g, 'moyenne'],
  [/\bfdp\b/g, 'fiche de paie'],
]

let vocabulary: Set<string> | undefined

/** « Netflix », « Léa »: the examples write a name with its capital. */
const isName = (word: string) => /^(?:[ldcjmnst][’'])?\p{Lu}/u.test(word)

/** Every word Capi knows, whoever asks: never the name of a shop. */
export function knownWords(): ReadonlySet<string> {
  vocabulary ??= new Set(
    [
      ...ASIDE_WORDS,
      ...EXAMPLE_PHRASES.flatMap(({ text }) =>
        text.split(' ').filter((word) => !isName(word)),
      ),
      ...Object.values(CATEGORY_WORDS).flat(),
      ...Object.values(WIDER_WORDS).flat(),
    ].flatMap((text) => foldForMatch(text).split(' ')),
  )
  return vocabulary
}

/** « Arrivent » and « arrive »: another ending is no typo. */
const sameStart = (said: string, word: string) =>
  said.startsWith(word.slice(0, Math.max(4, word.length - 1)))

/** A word Capi knows, in the singular or the plural. */
export function isKnownWord(word: string): boolean {
  const words = knownWords()
  return (
    words.has(word) ||
    words.has(`${word}s`) ||
    words.has(word.replace(/s$/, ''))
  )
}

/** « Avce » for « avec »: two letters the wrong way round. */
const swapped = (said: string, word: string) =>
  said.length === word.length &&
  said.length === 4 &&
  [...said].sort().join('') === [...word].sort().join('') &&
  typosBetween(said, word) === 1

/** Real words, one or two letters away from one of Capi's. */
const NO_TYPO = new Set(
  'athenes coiffure espagne femme massage montagne parents paris plage poker'.split(
    ' ',
  ),
)

/** The known word a typo was meant for, or the word as it is. */
function mended(said: string): string {
  if (said.length < 4 || /\d/.test(said) || NO_TYPO.has(said)) return said
  let best = said
  let fewest = Number.POSITIVE_INFINITY
  for (const word of knownWords()) {
    if (!meantFor(said, word) && !swapped(said, word)) continue
    if (sameStart(said, word)) return said
    const typos = typosBetween(said, word)
    if (typos < fewest) [best, fewest] = [word, typos]
  }
  return best
}

/**
 * A question as it was meant: short forms written out, typos mended against
 * the words Capi knows. The user's own `names` are never touched, nor what
 * follows « chez »: a shop is not a typo.
 */
export function spellOut(question: string, names: ReadonlySet<string>): string {
  let text = foldForMatch(question.replace(/%/g, ' pourcent '))
  for (const [short, long] of SHORT) text = text.replace(short, long)
  return text
    .split(' ')
    .map((word, at, all) =>
      isKnownWord(word) || names.has(word) || all[at - 1] === 'chez'
        ? word
        : mended(word),
    )
    .join(' ')
}
