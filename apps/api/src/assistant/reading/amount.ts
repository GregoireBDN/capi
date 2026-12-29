import { foldForMatch } from '#/common/fold-for-match'
import { numberEnding, readNumber } from './number-words'

/** Above, it is no amount someone types: an account number, a phone. */
const MAX_EUROS_DIGITS = 9

const EURO = String.raw`(?:€|euros?\b|eur\b|balles?\b|e\b)`
/** « 1 234 », « 1.234 » or « 1234 », then « ,56 »; « 2k » is 2 000. */
const FIGURE = String.raw`(\d{1,3}(?:[ .]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?!\d)(k\b)?`

/** « 42,50 € », « 12€50 », « 12 euros 50 ». */
const WITH_EURO = new RegExp(
  String.raw`(?<![\d.,])${FIGURE}\s*${EURO}(?:\s*(\d{2})(?!\d|\s*(?:€|euros?)))?`,
  'i',
)
const ALONE = new RegExp(String.raw`(?<![\d.,/-])${FIGURE}(?![\d/-])`, 'gi')

/** What a number counts when it is no amount: « 6 mois », « 45 km ». */
const COUNTED =
  /^\s*(?:%|er\b|x\b|h\b|heures?|jours?|semaines?|mois|trimestres?|ans?\b|annees?|km\b|kilometres?|fois|parts?\b|actions?|titres?|personnes?|btc|bitcoins?|eth\b|ethereums?|categories|comptes?|operations?|(?:plus|moins) (?:gros|grand|petit|cher|eleve)|(?:derni|premi)er|janv|fev|mars|avr|mai\b|juin|juil|aout|sept|oct|nov|dec)/
/** « le 12 », « en 2025 », « top 5 », « les 3 derniers mois ». */
const NOT_BEFORE = /(?:\b(?:le|du|au|top|les|en|annee|depuis|numero|no)\s*)$/
const YEAR = /^(?:19|20)\d\d$/

function toCents(
  whole: string,
  decimals: string | undefined,
  thousands: string | undefined,
): number | null {
  const digits = whole.replace(/\D/g, '')
  if (digits.length > MAX_EUROS_DIGITS) return null
  const cents = Number(digits) * 100 + Number((decimals ?? '').padEnd(2, '0'))
  return thousands ? cents * 1000 : cents
}

/** Lower case, no accent, plain spaces and apostrophes, figures untouched. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[’']/g, ' ')
}

/** An amount read, and what is left of the sentence without it. */
interface Found {
  readonly cents: number
  readonly rest: string
}

/** « cinquante euros », « douze balles cinquante », as dictation writes. */
function spokenAmount(text: string): Found | null {
  const [before, after] = foldForMatch(text).split(/\b(?:euros?|balles?)\b/, 2)
  if (after === undefined) return null
  const euros = numberEnding(before.trim().split(' '))
  if (euros === null) return null
  const next = after.trim().split(' ').slice(0, 2)
  const cents = readNumber(next) ?? readNumber(next.slice(0, 1))
  return {
    cents: euros * 100 + (cents !== null && cents < 100 ? cents : 0),
    rest: `${before} ${after}`,
  }
}

const without = (text: string, { 0: said, index }: RegExpMatchArray) =>
  `${text.slice(0, index)} ${text.slice(index! + said.length)}`

/** « ajoute un resto à 42,50 »: a number that counts nothing else. */
function lonelyAmount(text: string): Found | null {
  for (const match of text.matchAll(ALONE)) {
    const before = text.slice(0, match.index)
    const after = text.slice(match.index + match[0].length)
    if (COUNTED.test(after) || YEAR.test(match[0])) continue
    if (!match[2] && NOT_BEFORE.test(before)) continue
    const cents = toCents(match[1], match[2], match[3])
    return cents === null ? null : { cents, rest: without(text, match) }
  }
  return null
}

function writtenAmount(text: string): Found | null {
  const match = WITH_EURO.exec(text)
  if (!match) return null
  const cents = toCents(match[1], match[2] ?? match[4], match[3])
  return cents === null ? null : { cents, rest: without(text, match) }
}

const findAmount = (question: string): Found | null => {
  const text = plain(question)
  return writtenAmount(text) ?? spokenAmount(question) ?? lonelyAmount(text)
}

/** What a question says of amounts, in cents, never signed. */
export interface SaidAmounts {
  /** « 42,50 € ». */
  readonly amount: number | null
  /** « Plus de 100 € », « moins de 10 € », « entre 20 et 50 € ». */
  readonly min: number | null
  readonly max: number | null
  /** The question without them, for what is read next. */
  readonly rest: string
}

const BETWEEN = new RegExp(
  String.raw`\bentre ${FIGURE}\s*${EURO}?\s*et ${FIGURE}(?:\s*${EURO}|(?=\s*(?:\?|$|ce|en|cette|depuis|le mois)))`,
  'i',
)
const ABOVE =
  /\b(?:(?:de )?plus (?:de|que)|(?:au[- ])?dessus de|depass\w+|superieure?s? a|a partir de|au moins|minimum)\s*$/
const BELOW =
  /\b(?:(?:de )?moins (?:de|que)|(?:en[- ]|au[- ])?dessous de|inferieure?s? a|jusqu a|au plus|maximum)\s*$/

/**
 * The amounts a sentence gives, in cents, exact: digits are read as digits,
 * never through a float.
 */
export function readAmounts(question: string): SaidAmounts {
  const text = plain(question)
  const none = { amount: null, min: null, max: null }
  const between = BETWEEN.exec(text)
  if (between) {
    const [, from, fromCents, fromThousands, to, toRest, toThousands] = between
    return {
      amount: null,
      min: toCents(from, fromCents, fromThousands),
      max: toCents(to, toRest, toThousands),
      rest: without(text, between),
    }
  }
  const found = findAmount(question)
  if (!found) return { ...none, rest: question }
  const { cents, rest } = found
  const said = text.slice(0, commonStart(text, rest))
  if (ABOVE.test(said)) return { ...none, min: cents, rest }
  if (BELOW.test(said)) return { ...none, max: cents, rest }
  return { ...none, amount: cents, rest }
}

/** Where the amount was: up to there, both texts are the same. */
function commonStart(text: string, rest: string): number {
  let at = 0
  while (at < rest.length && text[at] === rest[at]) at += 1
  return at
}

/** The one amount a sentence gives; `null` when it gives none. */
export function readAmount(question: string): number | null {
  return findAmount(question)?.cents ?? null
}
