import { foldForMatch } from '#/common/fold-for-match'
import type { AccountType } from '#/database/schema'
import { type NamedAccount, takeAccount } from './accounts'
import { readAmounts } from './amount'
import { CATEGORY_WORDS } from './category-words'
import type { SaidMeasure } from './measure'
import { type Named, readName } from './names'
import { currentLike, findPeriod, type QuestionPeriod } from './period'
import { Sentence } from './sentence'
import { takeShop } from './shops'
import { isAside } from './sought'
import { isKnownWord, spellOut } from './spelling'

/** A category of the user; `slug` when it is one of Capi's own. */
export interface NamedCategory extends Named {
  readonly slug: string | null
}

/** What the user has, by name: a question is read against it alone. */
export interface KnownNames {
  readonly categories: readonly NamedCategory[]
  readonly accounts: readonly NamedAccount[]
  readonly people: readonly Named[]
  readonly envelopes: readonly Named[]
  /** The shops they went to and what they subscribe to, the latest first. */
  readonly shops: readonly string[]
  /** Those of `shops` they subscribe to. */
  readonly subscriptions: readonly string[]
}

/** What an answer narrows its figures to. */
export interface SaidThings {
  readonly categoryId: string | null
  readonly accountId: string | null
  /** « Mes livrets »: every account of a type, when it is not one alone. */
  readonly accountType: AccountType | null
  readonly personId: string | null
  readonly envelopeId: string | null
  /** A shop, or the words that name nothing known: « Biocoop ». */
  readonly sought: string | null
}

/** What a question says besides its request. */
export interface QuestionDetails extends SaidThings, SaidMeasure {
  /** Cents, never signed: « 12 € » says no direction. */
  readonly amount: number | null
  /** « Plus de 100 € », « moins de 10 € ». */
  readonly minCents: number | null
  readonly maxCents: number | null
  readonly period: QuestionPeriod | null
  /** « Par rapport à novembre »: what the period is compared with. */
  readonly against: QuestionPeriod | null
}

/** A question read once, before its request is known. */
export interface QuestionWords extends SaidThings {
  readonly amount: number | null
  readonly minCents: number | null
  readonly maxCents: number | null
  /** The periods said, in the order they are said. */
  readonly periods: readonly QuestionPeriod[]
  /** Typos mended, in folded words: what the request is told from. */
  readonly text: string
  /** The same without the days, the amounts, the account and the shop. */
  readonly left: string
  /** It ends with a question mark. */
  readonly asked: boolean
}

const COMPARES = /\b(?:compar\w+|differences?|ecarts?|versus)\b/

const idOf = (one: Named | null) => one?.id ?? null

/** Every word of the user's names: never taken for a typo. */
function wordsOfNames(known: KnownNames): ReadonlySet<string> {
  const { categories, accounts, people, envelopes, shops } = known
  const named = [categories, accounts, people, envelopes].flat()
  return new Set(
    [...named.map(({ name }) => name), ...shops].flatMap((name) =>
      foldForMatch(name).split(' '),
    ),
  )
}

function takePeriods(sentence: Sentence, today: string): QuestionPeriod[] {
  // « La différence entre novembre et octobre »: two months, no range.
  if (COMPARES.test(sentence.left)) sentence.takeWords('entre')
  const periods: QuestionPeriod[] = []
  while (periods.length < 2) {
    const found = findPeriod(sentence.left, today)
    if (!found || !sentence.takeWords(found.said)) break
    const { from, to, unit } = found
    periods.push({ from, to, unit })
  }
  return periods
}

/** « Chez Biocoop », « en plongée », « à la Fnac »: a name stands here. */
const BEFORE_A_NAME =
  /(?:\b(?:chez|enveloppe|au|aux|en|pour|de|du|des|sur|dans|avec|a la|a l)|(?<![\p{L}])(?:à|d))(?: (?:la|le|les|l|ma|mon|mes|un|une))?$/iu
const FEW_WORDS = 4

/** Where a name stands, with its capital, or next to nothing else. */
const namesSomething = (word: string, before: string, length: number) =>
  (before !== '' && /^\p{Lu}/u.test(word)) ||
  length <= FEW_WORDS ||
  BEFORE_A_NAME.test(before)

/**
 * What no list of Capi knows, in the words of the question: a shop never
 * been to, a thing. Better « Rien avec « plongée » » than the total of
 * everything; but « mangé dehors » names nothing.
 */
function unknownWords(question: string, sentence: Sentence): string | null {
  const left = new Set(sentence.left.split(' '))
  const words = question
    .replace(/[’']/g, ' ')
    .split(/[\s,;:!?().«»"]+/)
    .filter(Boolean)
  const unknown = words.filter((word, at) => {
    const folded = foldForMatch(word)
    if (!left.has(folded) || folded.length < 2 || /\d/.test(folded))
      return false
    if (isAside(folded) || isKnownWord(folded)) return false
    return namesSomething(word, words.slice(0, at).join(' '), words.length)
  })
  return unknown.length > 0 ? unknown.join(' ') : null
}

/**
 * Reads the amounts, the days and the names a question gives, the precise
 * ones first, each word once.
 */
export function readWords(
  question: string,
  known: KnownNames,
  today: string,
): QuestionWords {
  const names = wordsOfNames(known)
  const amounts = readAmounts(question)
  const sentence = new Sentence(spellOut(amounts.rest, names))
  const periods = takePeriods(sentence, today)
  const account = takeAccount(sentence, known.accounts)
  const people = readName(sentence.left, known.people)
  const envelope = readName(sentence.left, known.envelopes)
  const categories = known.categories
    // « Le virement de 300 € » is any of them, not « Virement interne ».
    .filter(({ slug }) => !slug?.endsWith('_transfer'))
    .map((category) => ({
      ...category,
      also: category.slug ? CATEGORY_WORDS[category.slug] : undefined,
    }))
  const shop = takeShop(sentence, known.shops)
  const category = readName(sentence.left, categories)
  const named = [people, envelope, category].some((one) => one !== null)
  return {
    amount: amounts.amount,
    minCents: amounts.min,
    maxCents: amounts.max,
    periods,
    ...account,
    categoryId: idOf(category),
    personId: idOf(people),
    envelopeId: idOf(envelope),
    sought: shop ?? (named ? null : unknownWords(question, sentence)),
    text: spellOut(question, names),
    left: sentence.left,
    asked: /\?\s*$/.test(question),
  }
}

/** The end of « par rapport à # », « qu’en # »: what it is compared with. */
const AGAINST =
  /\b(?:que?|qu|rapport(?: a| au)?|avec|versus|a|au|depuis)(?: (?:en|l|le|la|au|a|celles? de|ceux de|de|d))* #/

/** « Plus qu’en novembre »: this month, against November. */
export function readPeriods(
  { periods, left }: Pick<QuestionWords, 'periods' | 'left'>,
  { measure }: SaidMeasure,
  today: string,
): Pick<QuestionDetails, 'period' | 'against'> {
  const [first = null, second = null] = periods
  if (measure !== 'compare') return { period: first, against: null }
  if (second) return { period: first, against: second }
  const now = first && currentLike(first, today)
  if (first && now && first.to < now.from && AGAINST.test(left))
    return { period: now, against: first }
  return { period: first, against: null }
}
