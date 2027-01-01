import { numberStart, readNumber } from '../reading/number-words'
import { DRAFT_KM_MAX } from './draft'

const KM = String.raw`(?:km|kms|kilometres?|bornes)\b`
const IN_DIGITS = new RegExp(
  String.raw`(?<![\d.,])(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d)\d*)? ?${KM}`,
)
const IN_WORDS = new RegExp(String.raw`^(.*?) ?${KM}`)
/** « 120 », answered to « Combien de km ? ». */
const ALONE = /(?<![\d.,])(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d)\d*)?(?![\d.,])/

/** A whole number of km, as its page: « 12,5 km » is 13. */
function whole([, digits, decimal = '0']: RegExpExecArray): number {
  return Number(digits.replace(/ /g, '')) + (Number(decimal) >= 5 ? 1 : 0)
}

/** How far; null when nothing says it, or more than a trip may be. */
export function kmSaid(question: string, isAsked = false): number | null {
  // `plain` leaves the point of « 12.5 », and the comma is in the text only.
  const text = question
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s\u00a0\u202f]+/g, ' ')
  const written = IN_DIGITS.exec(text) ?? (isAsked ? ALONE.exec(text) : null)
  const km = written ? whole(written) : kmInWords(text, isAsked)
  return km !== null && km >= 1 && km <= DRAFT_KM_MAX ? km : null
}

/** « Cent vingt kilomètres ». */
function kmInWords(text: string, isAsked: boolean): number | null {
  const plain = text.replace(/[-’']/g, ' ')
  const before = IN_WORDS.exec(plain)?.[1] ?? (isAsked ? plain : null)
  if (before === null) return null
  const words = before.trim().split(' ')
  return readNumber(words.slice(numberStart(words)))
}
