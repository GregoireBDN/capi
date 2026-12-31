import { type Named, readName } from './names'
import { type OwnWord, takeOwn } from './own-words'
import { Sentence } from './sentence'
import { takeShop } from './shops'

/** A category or a shop: what operations are narrowed to. */
export interface OneThing {
  readonly categoryId: string | null
  readonly sought: string | null
}

/**
 * One more thing named beside the first: « courses **et restos** », or taken
 * out of it: « tout **sauf le loyer** ».
 */
export interface OtherThing extends OneThing {
  readonly out: boolean
}

export interface SeveralThings {
  /** The first one named; nothing for « tout sauf le loyer ». */
  readonly first: OneThing
  readonly others: readonly OtherThing[]
}

interface Known {
  readonly categories: readonly Named[]
  readonly shops: readonly string[]
  readonly own: readonly OwnWord[]
  /** What no list knows, in some words of the question. */
  readonly unknown: (words: Sentence) => string | null
}

const NOTHING: OneThing = { categoryId: null, sought: null }
/** As many as one figure can add up, or leave out, and still be read. */
export const SEVERAL_MOST = 8
const MOST = SEVERAL_MOST / 2

const EXCEPT =
  /\b(?:sauf|hors|excepte|hormis|a part|en dehors d(?:e|es|u)|sans(?! (?:depasser|exploser|deborder))(?: compter)?)\b(.*)$/
const AND = / (et|ou|puis) /

const key = ({ categoryId, sought }: OneThing) => categoryId ?? sought

/** « La salle », once the user said what it is. */
export function takeOwnThing(
  words: Sentence,
  own: readonly OwnWord[],
): OneThing | null {
  const one = takeOwn(words, own, ['shop', 'category'])
  if (!one) return null
  return one.kind === 'shop'
    ? { categoryId: null, sought: one.thing }
    : { categoryId: one.thing, sought: null }
}

/** The one thing some words name, taken out of them. */
function takeOne(words: Sentence, known: Known): OneThing | null {
  const own = takeOwnThing(words, known.own)
  if (own) return own
  const sought = takeShop(words, known.shops)
  if (sought) return { categoryId: null, sought }
  const categoryId = readName(words.left, known.categories)?.id ?? null
  if (categoryId) return { categoryId, sought: null }
  const unknown = known.unknown(words)
  return unknown ? { categoryId: null, sought: unknown } : null
}

/** What each part of « a, b et c » names, once each. */
function takeEach(words: string, known: Known) {
  // The words between two parts are kept: every other one of these.
  const pieces = words.split(AND)
  const parts = pieces
    .filter((_, at) => at % 2 === 0)
    .map((part) => new Sentence(part))
  const named = new Map<string | null, OneThing>()
  for (const part of parts) {
    const one = takeOne(part, known)
    if (one && !named.has(key(one))) named.set(key(one), one)
  }
  return {
    things: [...named.values()].slice(0, MOST),
    left: parts
      .flatMap((part, at) => [part.left, pieces[2 * at + 1] ?? ''])
      .join(' ')
      .trim(),
  }
}

/**
 * Several categories or shops in one question. `null` when it names one or
 * none: it is then read as a whole. The sentence keeps what is not a name.
 */
export function takeSeveral(
  sentence: Sentence,
  known: Known,
): SeveralThings | null {
  const except = EXCEPT.exec(sentence.left)
  const out = except ? takeEach(except[1], known) : null
  const others = (out?.things ?? []).map((one) => ({ ...one, out: true }))
  const kept = out && others.length > 0 ? except!.index : undefined
  const { things, left } = takeEach(sentence.left.slice(0, kept), known)
  if (things.length < 2 && others.length === 0) return null
  sentence.keep(others.length > 0 ? `${left} # ${out!.left}` : left)
  const [first = NOTHING, ...more] = things
  return {
    first,
    others: [...more.map((one) => ({ ...one, out: false })), ...others],
  }
}

/**
 * « Courses et restos », then « sans les restos »: the groceries alone, not
 * both of them less one.
 */
export function settled({ first, others }: SeveralThings): SeveralThings {
  const added = [first, ...others.filter(({ out }) => !out)]
  const left = others.filter(({ out }) => out)
  const isOut = (one: OneThing) => left.some((out) => key(out) === key(one))
  const kept = added.filter((one) => !isOut(one))
  if (kept.length === 0 || kept.length === added.length)
    return { first, others }
  const [{ categoryId, sought }, ...more] = kept
  return {
    first: { categoryId, sought },
    others: [
      ...more.map((one) => ({ ...one, out: false })),
      ...left.filter((out) => !added.some((one) => key(one) === key(out))),
    ],
  }
}
