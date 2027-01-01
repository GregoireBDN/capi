import { foldForMatch } from '#/common/fold-for-match'
import type { AccountType, TransactionKind } from '#/database/schema'
import { type NamedAccount, takeAccount } from './accounts'
import { readAmounts } from './amount'
import { takeBeside } from './beside'
import { takeCar } from './cars'
import { CATEGORY_WORDS, WIDER_WORDS } from './category-words'
import type { SaidMeasure } from './measure'
import { type Named, readName, sameWord, wordsOf } from './names'
import { type OwnWord, ownWordsIn, takeOwn } from './own-words'
import { currentLike, findPeriod, joined, type QuestionPeriod } from './period'
import { takeSaidAround } from './said-around'
import { Sentence } from './sentence'
import {
  type OneThing,
  type OtherThing,
  takeOwnThing,
  takeSeveral,
} from './several'
import { takeShop } from './shops'
import { isAside, isThing } from './sought'
import { isKnownWord, spellOut } from './spelling'

/** A category of the user; `slug` when it is one of Capi's own. */
export interface NamedCategory extends Named {
  readonly slug: string | null
  /** What it files: « Salaire » is no expense, whatever is asked of it. */
  readonly kind: TransactionKind
}

/** What the user has, by name: a question is read against it alone. */
export interface KnownNames {
  readonly categories: readonly NamedCategory[]
  readonly accounts: readonly NamedAccount[]
  readonly people: readonly Named[]
  readonly envelopes: readonly Named[]
  /** The cars of « Voitures »; none while the module is off. */
  readonly cars: readonly Named[]
  /** The shops they went to and what they subscribe to, the latest first. */
  readonly shops: readonly string[]
  /** Those of `shops` they subscribe to. */
  readonly subscriptions: readonly string[]
  /** What they said a word of theirs names (#1712): read before the rest. */
  readonly own: readonly OwnWord[]
}

/** What an answer narrows its figures to. */
export interface SaidThings {
  readonly categoryId: string | null
  readonly accountId: string | null
  /** « Mes livrets »: every account of a type, when it is not one alone. */
  readonly accountType: AccountType | null
  readonly personId: string | null
  readonly envelopeId: string | null
  readonly carId: string | null
  /** A shop, or the words that name nothing known: « Biocoop ». */
  readonly sought: string | null
  /** « Courses et restos », « tout sauf le loyer »: the other ones. */
  readonly others: readonly OtherThing[]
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

/** In which folded words something was read (#1711). */
export interface ReadIn {
  readonly account: string | null
  readonly periods: readonly string[]
  /** What Capi has nowhere: « en ligne ». */
  readonly beside: readonly string[]
  /** What no list knows beside what is named: « à Lyon ». */
  readonly unknown: string | null
  /** The user's own words that it says. */
  readonly own: readonly OwnWord[]
}

/** A question read once, before its request is known. */
export interface QuestionWords extends SaidThings {
  readonly readIn: ReadIn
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

/** « À Troyes »: a capital inside a sentence. */
const PROPER = /(?<=\S\s+)\p{Lu}\p{Ll}+/gu

/** Every word of the user's names, and of others': never a typo. */
function wordsOfNames(
  known: KnownNames,
  question: string,
): ReadonlySet<string> {
  const { categories, accounts, people, envelopes, cars, shops, own } = known
  const named = [categories, accounts, people, envelopes, cars].flat()
  return new Set(
    [
      ...named.map(({ name }) => name),
      ...own.map(({ said }) => said),
      ...shops,
      ...(question.match(PROPER) ?? []),
    ].flatMap((name) => foldForMatch(name).split(' ')),
  )
}

/** « Janvier, février et mars ». */
const MOST_PERIODS = 6
const ANY_MONTH =
  /^(?:(?:d|du|le|mon|au|de|en|l|la|sur|dans) )*(?:mois?|annee|semaine)$/

function takePeriods(sentence: Sentence, today: string) {
  // « La différence entre novembre et octobre »: two months, no range.
  if (COMPARES.test(sentence.left)) sentence.takeWords('entre')
  const all: { period: QuestionPeriod; said: string }[] = []
  while (all.length < MOST_PERIODS) {
    const found = findPeriod(sentence.left, today)
    if (!found || !sentence.takeWords(found.said)) break
    const { from, to, unit } = found
    all.push({ period: { from, to, unit }, said: found.said })
  }
  // « Du mois de novembre », « de l’année 2025 »: not this one.
  const named = all.filter(({ said }) => !ANY_MONTH.test(said))
  const kept = named.length > 0 ? named : all
  return {
    periods: kept.map(({ period }) => period),
    said: kept.map(({ said }) => said),
  }
}

/** An envelope, and its name while the sentence still says it. */
function saidEnvelope(
  sentence: Sentence,
  { envelopes }: KnownNames,
  own: readonly OwnWord[],
): { envelopeId: string | null; called: string } {
  const taught = takeOwn(sentence, own, ['envelope'])
  if (taught) return { envelopeId: taught.thing, called: '' }
  const envelope = readName(sentence.left, envelopes)
  return { envelopeId: idOf(envelope), called: envelope?.name ?? '' }
}

/** Takes out what the sentence says of a name: « les imprévus ». */
function takeName(sentence: Sentence, name: string): void {
  const names = wordsOf(name).filter(({ length }) => length > 2)
  for (const word of sentence.left.split(' '))
    if (names.some((one) => sameWord(wordsOf(word)[0], one)))
      sentence.takeWords(word)
}

/**
 * « Chez Biocoop », « en plongée », « à la Fnac », « coûte la piscine »: a
 * name stands here.
 */
const BEFORE_A_NAME =
  /(?:\b(?:chez|enveloppe|réserve|au|aux|en|pour|de|du|des|sur|dans|avec|a la|a l)(?: (?:la|le|les|l|ma|mon|mes|un|une))?|(?<![\p{L}])(?:(?:à|d)(?: (?:la|le|les|l|ma|mon|mes|un|une))?|la|le|les|ma|mon|mes))$/iu
const FEW_WORDS = 4

/** « Zoé me doit », « Zoé m’a rendu »: who does it stands first. */
const DOES = /^(?:me|m|nous|lui|doit)$/

/** Where a name stands, with its capital, or next to nothing else. */
const namesSomething = (words: readonly string[], at: number) =>
  (/^\p{Lu}/u.test(words[at]) && (at > 0 || DOES.test(words[at + 1] ?? ''))) ||
  BEFORE_A_NAME.test(words.slice(0, at).join(' '))

/**
 * What no list of Capi knows, in the words of the question: a shop never
 * been to, a thing. Better « Rien avec « plongée » » than the total of
 * everything; but « mangé dehors » names nothing.
 */
function unknownWords(
  question: string,
  sentence: Sentence,
  /** In a part of « a et b », next to nothing else: its own words count. */
  among?: number,
): string | null {
  const left = new Set(sentence.left.split(' '))
  const words = question
    .replace(/[’']/g, ' ')
    .split(/[\s,;:!?().«»"]+/)
    .filter(Boolean)
  const unknown = words.filter((word, at) => {
    const folded = foldForMatch(word)
    if (!left.has(folded) || folded.length < 2 || /\d/.test(folded))
      return false
    if (isAside(folded)) return false
    if (isKnownWord(folded) && !isThing(folded)) return false
    return (among ?? words.length) <= FEW_WORDS || namesSomething(words, at)
  })
  return unknown.length > 0 ? unknown.join(' ') : null
}

/** The categories with what people say for them. */
const alsoCalled = (
  categories: readonly NamedCategory[],
  words: Readonly<Record<string, readonly string[]>>,
): Named[] =>
  categories.map(({ id, name, slug }) => ({
    id,
    name,
    also: slug ? words[slug] : undefined,
  }))

/** The expense or income category some words name, by any of its names. */
export const readCategory = (
  words: string,
  { categories }: Pick<KnownNames, 'categories'>,
): NamedCategory | undefined => {
  const named = readName(
    words,
    alsoCalled(
      categories.filter(({ kind }) => kind !== 'transfer'),
      CATEGORY_WORDS,
    ),
  )
  return categories.find(({ id }) => id === named?.id)
}

/** The category and the shop of a question that names no other. */
function takeOne(
  question: string,
  sentence: Sentence,
  {
    known,
    categories,
    wider,
    own,
    someone,
  }: {
    known: KnownNames
    own: readonly OwnWord[]
    categories: readonly Named[]
    wider: readonly Named[]
    /** A person or an envelope is named already. */
    someone: boolean
  },
): OneThing {
  const theirs = takeOwnThing(sentence, own)
  if (theirs) return theirs
  const shop = takeShop(sentence, known.shops)
  const precise = readName(sentence.left, categories)
  const unknown =
    shop || someone || precise ? null : unknownWords(question, sentence)
  // « Ma voiture » is its fuel, but not « le garage de ma voiture ».
  const category = precise ?? (unknown ? null : readName(sentence.left, wider))
  return { categoryId: idOf(category), sought: shop ?? unknown }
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
  const names = wordsOfNames(known, question)
  const amounts = readAmounts(question)
  const sentence = new Sentence(
    // A comma counts as « et »: « courses, restos et essence ».
    spellOut(amounts.rest.replace(/,\s+/g, ' et '), names),
  )
  const { periods, said } = takePeriods(sentence, today)
  const own = ownWordsIn(sentence, known.own)
  const { words: accountWords, ...account } = takeAccount(
    sentence,
    known.accounts,
    own,
  )
  takeSaidAround(sentence)
  const beside = takeBeside(sentence, names)
  const carId = takeCar(sentence, known)
  const personId =
    takeOwn(sentence, own, ['person'])?.thing ??
    idOf(readName(sentence.left, known.people))
  const { envelopeId, called } = saidEnvelope(sentence, known, own)
  // « Le virement de 300 € » is any of them, not « Virement interne ».
  const filing = known.categories.filter(({ kind }) => kind !== 'transfer')
  const categories = alsoCalled(filing, CATEGORY_WORDS)
  const someone = [personId, envelopeId, carId].some((id) => id !== null)
  const several = someone
    ? null
    : takeSeveral(sentence, {
        categories,
        shops: known.shops,
        own,
        unknown: (part) =>
          unknownWords(question, part, part.left.split(' ').length),
      })
  const one =
    several?.first ??
    takeOne(question, sentence, {
      known,
      own,
      categories,
      // « Mes virements » are the ones between accounts, unless one is sought
      // or an account says which.
      wider: alsoCalled(
        amounts.amount === null && accountWords === null
          ? known.categories
          : filing,
        WIDER_WORDS,
      ),
      someone,
    })
  // Once the category is read: « vacances » may be both.
  takeName(sentence, called)
  return {
    readIn: {
      account: accountWords,
      periods: said,
      beside,
      unknown: unknownWords(question, sentence),
      own,
    },
    amount: amounts.amount,
    minCents: amounts.min,
    maxCents: amounts.max,
    periods,
    ...account,
    categoryId: one.categoryId,
    personId,
    envelopeId,
    carId,
    sought: one.sought,
    others: several?.others ?? [],
    text: spellOut(question, names),
    left: sentence.left,
    asked: /\?\s*$|\bou (?:pas|non)\s*$/i.test(question),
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
  if (measure !== 'compare')
    return { period: joined(periods) ?? first, against: null }
  if (second) return { period: first, against: second }
  const now = first && currentLike(first, today)
  if (first && now && first.to < now.from && AGAINST.test(left))
    return { period: now, against: first }
  return { period: first, against: null }
}
