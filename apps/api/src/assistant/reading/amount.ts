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
  /^\s*(?:%|er\b|x\b|h\b|heures?|jours?|semaines?|mois|trimestres?|ans?\b|annees?|km\b|kilometres?|fois|parts?\b|actions?|titres?|personnes?|btc|bitcoins?|eth\b|ethereums?|categories|comptes?|operations?|janv|fev|mars|avr|mai\b|juin|juil|aout|sept|oct|nov|dec)/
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

/** « cinquante euros », « douze balles cinquante », as dictation writes. */
function spokenAmount(text: string): number | null {
  const [before, after] = foldForMatch(text).split(/\b(?:euros?|balles?)\b/, 2)
  if (after === undefined) return null
  const euros = numberEnding(before.trim().split(' '))
  if (euros === null) return null
  const next = after.trim().split(' ').slice(0, 2)
  const cents = readNumber(next) ?? readNumber(next.slice(0, 1))
  return euros * 100 + (cents !== null && cents < 100 ? cents : 0)
}

/** « ajoute un resto à 42,50 »: a number that counts nothing else. */
function lonelyAmount(text: string): number | null {
  for (const match of text.matchAll(ALONE)) {
    const before = text.slice(0, match.index)
    const after = text.slice(match.index + match[0].length)
    if (COUNTED.test(after) || YEAR.test(match[0])) continue
    if (!match[2] && NOT_BEFORE.test(before)) continue
    return toCents(match[1], match[2], match[3])
  }
  return null
}

/**
 * The amount a sentence gives, in cents, exact: digits are read as digits,
 * never through a float. `null` when it gives none.
 */
export function readAmount(question: string): number | null {
  const text = plain(question)
  const written = WITH_EURO.exec(text)
  if (written) return toCents(written[1], written[2] ?? written[4], written[3])
  return spokenAmount(question) ?? lonelyAmount(text)
}
