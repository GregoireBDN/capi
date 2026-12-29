import { findAmount } from './printed-amount'

/**
 * The total a receipt or an invoice prints, from the line that says it (« À
 * payer », « Total TTC », « CB »…). Never guessed: no such line, no total.
 * Pure: no I/O and no logging.
 */

/** Words that name what was paid, the surest first. */
const TOTAL_WORDS: RegExp[] = [
  /\b(?:net\s+)?[àa]\s+payer\b|\bmontant\s+d[uû]\b/iu,
  /\btotal\b/iu,
  /\b(?:cb|carte bancaire|carte|paiement|r[èe]glement)\b/iu,
]
/** « Total » lines that are not what was paid. */
const NOT_TOTAL =
  /sous[- ]?total|total\s+(?:ht|tva|remises?|[ée]conomies?|articles?|points?)|\btva\b|rendu|monnaie/iu
/** Spaces of every kind, as one plain space. */
export const spaces = (text: string) =>
  text.replace(/[\s\u00a0\u202f]+/g, ' ').trim()

/** A price with its cents, and its currency when printed beside it. */
const PRICE =
  /(?<![\d.,])(?:[$£¥€]\s*)?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)[.,]\d{2}(?!\d)(?:\s*(?:€|eur\b|\$|usd\b|£|gbp\b|chf\b))?/giu

/** The last price on a line (« TOTAL 3 ARTICLES 23,45 € » is 23,45). */
function lastPrice(line: string) {
  const prices = [...line.matchAll(PRICE)]
  const last = prices.at(-1)
  return last ? findAmount(last[0]) : null
}

/** The amount on a total line, or on the line under it. */
export function receiptTotal(lines: readonly string[]) {
  for (const words of TOTAL_WORDS) {
    for (const [i, line] of lines.entries()) {
      if (!words.test(line) || NOT_TOTAL.test(line)) continue
      const found = lastPrice(line) ?? lastPrice(lines[i + 1] ?? '')
      if (found) return found
    }
  }
  return null
}
