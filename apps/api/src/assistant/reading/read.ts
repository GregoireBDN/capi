import type { IntentId } from '../intents'
import { type Confidence, recogniseByWords } from '../recognise'
import { takeBroad } from './broad'
import { CAR } from './cars'
import {
  type KnownNames,
  type QuestionDetails,
  type QuestionWords,
  readPeriods,
  readWords,
  type SaidThings,
} from './details'
import { AFFORD, readMeasure, type SaidMeasure } from './measure'
import { ruleFor } from './request'
import type { BroadWords, RuleWords } from './rules/rule'
import { NO_WORDS, type SaidWords, saidWords } from './said-words'
import { settled } from './several'
import { isPayer } from './shops'

/** What the question before was about: its request and all it said. */
export interface Subject extends Omit<QuestionDetails, 'amount' | 'against'> {
  readonly intent: IntentId
}

/** A question, understood. */
export interface Reading {
  /** `null` when it is not: the choices are offered instead. */
  readonly intent: IntentId | null
  readonly confidence: Confidence
  /** The likely requests, the most likely first. */
  readonly choices: readonly IntentId[]
  readonly details: QuestionDetails
  readonly said: SaidWords
  /** « Des infos sur… »: all there is on it, not one figure. */
  readonly broad: boolean
}

/** Too short to be a question of its own: « combien de fois », « en graphe ». */
const FEW_WORDS = 4

interface Heard {
  readonly intent: IntentId | null
  readonly confidence: Confidence
  readonly choices: readonly IntentId[]
  /** Its own words say the request, whatever came before. */
  readonly plain: boolean
}

/** « C’est quoi la capitale du Pérou », not « c’est quoi ce paiement ». */
const TRIVIA = /^c est quoi (?:la|le|l|les|un|une)\b/

/** « Ma voiture », « la Clio », never « l’assurance de ma voiture ». */
function isOfCars(
  { carId, personId, categoryId, sought, text, readIn }: QuestionWords,
  { cars, categories }: KnownNames,
): boolean {
  // « La bagnole », taught to be something else.
  if (readIn.own.length > 0) return false
  const says = carId !== null || CAR.test(text) || ODOMETER.test(text)
  if (cars.length === 0 || !says) return false
  const filed = categories.find(({ id }) => id === categoryId)
  // « La voiture de Camille », who may be paid like a shop too.
  const named = sought === null || personId !== null
  return named && (!filed || filed.slug === FUEL)
}
const FUEL = 'fuel'
/** « Combien au compteur ? »: only cars have one that Capi knows. */
const ODOMETER = /\bcompteurs?\b/

/** The rules first, for what they are sure of, then the example phrases. */
function hear(question: string, words: BroadWords, known: KnownNames): Heard {
  const typeSaid =
    words.accountType ??
    known.accounts.find(({ id }) => id === words.accountId)?.type ??
    null
  const said: RuleWords = {
    ...words,
    typeSaid,
    isSubscription: known.subscriptions.some((name) => name === words.sought),
    isShop:
      isPayer(words.sought) ||
      known.shops.some((name) => name === words.sought),
    isOfCars: isOfCars(words, known),
    namesOne: namesOne(words),
  }
  const rule = ruleFor(said)
  const voted = recogniseByWords(question)
  if (!rule) {
    // « C’est quoi la capitale du Pérou »: nothing to look for in Capi.
    const nothing = !namesOne(words) && words.amount === null
    if (voted.intent === 'search' && (nothing || TRIVIA.test(words.text)))
      return { ...voted, confidence: 'lost', plain: false }
    const long = words.text.split(' ').length > FEW_WORDS
    return { ...voted, plain: long && voted.confidence === 'sure' }
  }
  const intent =
    rule.intent === 'spending' ? spendingOf(words, known) : rule.intent
  return {
    intent,
    confidence: 'sure',
    choices: [intent, ...voted.choices],
    plain: !rule.bare,
  }
}

const THINGS = [
  'categoryId',
  'accountId',
  'accountType',
  'personId',
  'envelopeId',
  'carId',
  'sought',
] as const satisfies readonly (keyof SaidThings)[]

const namesOne = (words: SaidThings) =>
  THINGS.some((thing) => words[thing] !== null) ||
  words.others.some(({ out }) => !out)

/** « Dessus », « les », « c’est »: it speaks of what was just said. */
const POINTS_BACK =
  /\b(?:dessus|dedans|dessous|celle la|celui la|ceux la|ca)\b|\b(?:montre|liste|detaille|affiche|voir)(?: moi)? les$|^(?:c est|il est|elle est|ca)\b/

/** Whether a question goes on from the last one: « et en novembre ? ». */
function goesOn(words: BroadWords, heard: Heard): boolean {
  if (words.broad) return POINTS_BACK.test(words.text)
  if (/^et\b/.test(words.text)) return true
  if (namesOne(words)) return false
  if (POINTS_BACK.test(words.text)) return true
  if (heard.intent === 'follow_up') return true
  return !heard.plain && words.text.split(' ').length <= FEW_WORDS
}

/** « La CAF est arrivée ? »: no expense is ever filed there. */
function spendingOf(words: SaidThings, known: KnownNames): IntentId {
  const kind = known.categories.find(({ id }) => id === words.categoryId)?.kind
  if (kind === 'transfer') return 'search'
  return kind === 'income' ? 'income' : 'spending'
}

type Way = 'income' | 'expense'
/** What an expense named next is none of: « et les courses ? ». */
const OF_EXPENSES: ReadonlySet<IntentId> = new Set<IntentId>([
  'income',
  'cars',
  'overview',
])

/** Whether what is named is received or paid; `null` when either may be. */
function kindSaid(words: SaidThings, known: KnownNames): Way | null {
  if (known.subscriptions.some((name) => name === words.sought))
    return 'expense'
  const kind = known.categories.find(({ id }) => id === words.categoryId)?.kind
  return kind === 'income' || kind === 'expense' ? kind : null
}

/** « C’est quand la paie », « et le loyer ? »: paid, no more received. */
function otherWay(before: IntentId, said: Way | null): IntentId {
  if (OF_EXPENSES.has(before) && said === 'expense') return 'spending'
  return before === 'spending' && said === 'income' ? 'income' : before
}

/** What the new question says, over what the last one was about. */
function carryOn(said: QuestionDetails, previous: Subject): QuestionDetails {
  const things = namesOne(said) ? said : lessOf(previous, said.others)
  const asksAnew =
    said.measure !== null || said.per !== null || said.by !== null
  const asked = asksAnew ? said : previous
  return {
    ...said,
    ...pick(things),
    minCents: said.minCents ?? previous.minCents,
    maxCents: said.maxCents ?? previous.maxCents,
    // « Et par mois ? »: over more than the month just answered.
    period: said.period ?? (said.per === null ? previous.period : null),
    // « Combien de fois ? », « et par mois ? »: still how many times.
    measure:
      asked.measure ??
      (said.per && previous.measure === 'count' ? 'count' : null),
    per: said.period && !asksAnew ? null : asked.per,
    by: asked.by,
  }
}

/** « Et sans le loyer ? »: less of the same. */
function lessOf(previous: SaidThings, out: SaidThings['others']): SaidThings {
  const { first, others } = settled({
    first: previous,
    others: [...previous.others, ...out],
  })
  const { categoryId, sought } = first
  return { ...previous, categoryId, sought, others }
}

const pick = (things: SaidThings): SaidThings => ({
  categoryId: things.categoryId,
  accountId: things.accountId,
  accountType: things.accountType,
  personId: things.personId,
  envelopeId: things.envelopeId,
  carId: things.carId,
  sought: things.sought,
  others: things.others,
})

function measuredBy(
  words: QuestionWords,
  intent: IntentId | null,
): SaidMeasure {
  if (intent === 'forecast' && words.amount !== null) return AFFORD
  return intent
    ? readMeasure(intent, words)
    : { measure: null, per: null, by: null }
}

function detailsOf(
  words: QuestionWords,
  intent: IntentId | null,
  today: string,
): QuestionDetails {
  const measured = measuredBy(words, intent)
  return {
    ...pick(words),
    amount: words.amount,
    minCents: words.minCents,
    maxCents: words.maxCents,
    ...measured,
    ...readPeriods(words, measured, today),
  }
}

interface Context {
  readonly known: KnownNames
  readonly today: string
  readonly previous?: Subject
  /** The request, when a choice was tapped. */
  readonly chosen?: IntentId
}

/** What is asked of what, before its own words are looked at again. */
function understand(
  question: string,
  words: BroadWords,
  { known, today, previous, chosen }: Context,
): Omit<Reading, 'said' | 'broad'> {
  if (chosen)
    return {
      intent: chosen,
      confidence: 'sure',
      choices: [],
      details: detailsOf(words, chosen, today),
    }
  const heard = hear(question, words, known)
  if (previous && goesOn(words, heard)) {
    const intent =
      heard.plain && heard.intent !== 'follow_up' && heard.intent
        ? heard.intent
        : otherWay(previous.intent, kindSaid(words, known))
    return {
      intent,
      confidence: 'sure',
      choices: [],
      details: carryOn(detailsOf(words, intent, today), previous),
    }
  }
  const { intent, confidence, choices } = heard
  const understood = intent === 'follow_up' ? null : intent
  return {
    intent: confidence === 'lost' ? null : understood,
    confidence: understood ? confidence : 'lost',
    choices,
    details: detailsOf(words, understood, today),
  }
}

/**
 * Reads a question whole: what is asked, of what, over which days. With
 * the one before, a question that goes on from it keeps what it does not
 * change. No database and no figure: the exam reads the same way.
 */
export function readQuestion(question: string, context: Context): Reading {
  const { known, today } = context
  const asked = takeBroad(question)
  const { broad } = asked
  const words = { ...readWords(asked.question, known, today), broad }
  const reading = understand(asked.question, words, context)
  const { intent, details } = reading
  return {
    ...reading,
    broad,
    said: intent
      ? saidWords(question, words, { intent, details, known, today })
      : NO_WORDS,
  }
}
