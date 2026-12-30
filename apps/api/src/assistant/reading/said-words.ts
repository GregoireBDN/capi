import { foldForMatch } from '#/common/fold-for-match'
import { type IntentId, intentOf } from '../intents'
import { CATEGORY_WORDS, WIDER_WORDS } from './category-words'
import type { KnownNames, QuestionDetails, QuestionWords } from './details'
import { type Named, wordsOf } from './names'
import { NAMES_THINGS, NARROWED_BY, type Narrowing } from './narrowed-by'
import type { OwnWordKind } from './own-words'
import { joined } from './period'
import { LEADS, Typed } from './typed'

/**
 * How a question was read, in its own words (#1711): what can be changed
 * with a tap, and what the answer leaves out. Empty when it says it all.
 */
export interface SaidWords {
  /** « ma carte resto ». */
  readonly account: string | null
  /** « en novembre ». */
  readonly period: string | null
  /** « en ligne », « à Lyon ». */
  readonly unused: readonly string[]
  /** What nothing of the user's is called: « la salle » (#1712). */
  readonly unknown: string | null
}

export const NO_WORDS: SaidWords = {
  account: null,
  period: null,
  unused: [],
  unknown: null,
}

const nameOf = (id: string | null, among: readonly Named[]) =>
  among.find((one) => one.id === id)?.name

/** What the question names, and the names it may be said with. */
function named(
  words: QuestionWords,
  { categories, people, envelopes, cars }: KnownNames,
  intent: IntentId,
): readonly (readonly [Narrowing, readonly string[]])[] {
  const category = categories.find(
    ({ id, kind }) =>
      id === words.categoryId &&
      // « Mon épargne » is what is asked, not the transfers of that name.
      !(intent === 'savings' && kind === 'transfer'),
  )
  const only = (name: string | null | undefined) => (name ? [name] : [])
  const own = (kind: OwnWordKind) =>
    words.readIn.own.flatMap((one) => (one.kind === kind ? [one.said] : []))
  return [
    [
      'category',
      [
        ...only(category?.name),
        ...(CATEGORY_WORDS[category?.slug ?? ''] ?? []),
        ...(WIDER_WORDS[category?.slug ?? ''] ?? []),
        ...own('category'),
      ],
    ],
    ['shop', [...only(words.sought), ...own('shop')]],
    ['person', [...only(nameOf(words.personId, people)), ...own('person')]],
    [
      'envelope',
      [...only(nameOf(words.envelopeId, envelopes)), ...own('envelope')],
    ],
    ['car', only(nameOf(words.carId, cars))],
  ]
}

/** The unknown words that nothing read since: neither looked for nor a name. */
function strangers(words: QuestionWords, names: readonly string[]): string[] {
  const read = new Set(
    [...names, ...words.others.map(({ sought }) => sought ?? '')].flatMap(
      wordsOf,
    ),
  )
  return (words.readIn.unknown ?? '')
    .split(' ')
    .filter((word) => word && !wordsOf(word).every((one) => read.has(one)))
}

/** « Mes abonnements ce mois-ci »: any figure is of now. */
const isNow = ({ periods: [period] }: QuestionWords, today: string) =>
  period !== undefined && period.from <= today && period.to >= today

/** « Sur mon compte »: money in general, no account in particular. */
const ANY_ACCOUNT = /^(?:(?:mon|mes|le|les) )?comptes?$/

interface Read {
  readonly intent: IntentId
  readonly details: QuestionDetails
  readonly known: KnownNames
  readonly today: string
}

/** The words that say the account and the days, whatever is done with them. */
function placed(
  typed: Typed,
  { readIn, periods: all }: QuestionWords,
  { against }: QuestionDetails,
) {
  const { account, periods } = readIn
  // « Novembre et octobre »: two of them are not one to change.
  const alone = periods.length === 1 && !against
  const apart = !against && !joined(all)
  return {
    account:
      account &&
      (typed.find(account, LEADS.account) ??
        typed.naming([account], LEADS.account)),
    period: alone ? typed.find(periods[0], LEADS.period) : null,
    // « Mars et octobre »: the figure is of the first.
    otherPeriods: (apart ? periods.slice(1) : []).map((said) =>
      typed.find(said, LEADS.period),
    ),
  }
}

/**
 * The words the user can say the meaning of: what no list knows, whether
 * it was looked for as it is or left out. Those next to each other only.
 */
function toLearn(typed: Typed, { readIn }: QuestionWords): string | null {
  const words = (readIn.unknown ?? '').split(' ').map(foldForMatch)
  return (
    typed.find(words.join(' '), LEADS.thing) ??
    typed.find(words[0], LEADS.thing)
  )
}

/** Reads a question once more, to find back the words of what was read. */
export function saidWords(
  question: string,
  words: QuestionWords,
  { intent, details, known, today }: Read,
): SaidWords {
  if (intentOf(intent).kind !== 'answer') return NO_WORDS
  const uses = (kind: Narrowing) => NARROWED_BY[intent]?.includes(kind) ?? false
  const typed = new Typed(question)
  const { account, period, otherPeriods } = placed(typed, words, details)
  const names = named(words, known, intent).map(
    ([kind, all]) => [kind, typed.naming(all, LEADS.other), all] as const,
  )
  const used = names.filter(([kind]) => uses(kind)).map(([, said]) => said)
  const nowhere = [
    ...words.readIn.beside,
    ...strangers(
      words,
      names.flatMap(([, , all]) => all),
    ).map(foldForMatch),
  ]
  const unused = [
    ...(uses('words') ? [] : nowhere).map((said) =>
      typed.find(said, LEADS.other),
    ),
    // « Vacances » is an envelope and a category: one of them is enough.
    ...names
      .filter(([kind, said]) => !uses(kind) && !used.includes(said))
      .map(([, said]) => said),
    uses('account') || ANY_ACCOUNT.test(words.readIn.account ?? '')
      ? null
      : account,
    uses('period') || isNow(words, today) ? null : period,
    ...otherPeriods,
  ]
  // « 150 € de chaussures »: what the sum is for changes nothing, and it
  // is no mistake.
  const afford = details.measure === 'afford'
  return {
    account: uses('account') ? account : null,
    period: uses('period') ? period : null,
    unused: afford ? [] : [...new Set(unused.filter((one) => one !== null))],
    unknown: NAMES_THINGS.has(intent) ? toLearn(typed, words) : null,
  }
}
