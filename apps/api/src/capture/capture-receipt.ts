import { findReceiptDay } from './capture-days'
import { findAmount } from './capture-phrase'
import type { ImageReading } from './capture-screen'

/**
 * The text iOS reads from a photo of a receipt (#1020), turned into one
 * payment: the merchant from the top, the total from the line that says
 * it (« À payer », « Total TTC », « CB »…), the day printed on it. A
 * receipt of several amounts without such a line gives nothing: the total
 * is never guessed. Pure: no I/O and no logging.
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
/** Lines at the top that are not the merchant's name. */
const NOT_MERCHANT =
  /ticket|bienvenue|merci|re[çc]u|facture|caisse|t[ée]l|siret|siren|www\.|https?:|@|\b\d{5}\b|^\W*$/iu

/** How many top lines may hold the merchant's name. */
const MERCHANT_LINES = 5

/** Whether the text reads like a receipt rather than a bank app. */
export const looksLikeReceipt = (text: string): boolean =>
  /\btotal\b|[àa]\s+payer|\btva\b|ticket|caisse|rendu/iu.test(text)

const spaces = (text: string) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim()

/** A price with its cents, and its currency when printed beside it. */
const PRICE =
  /(?:[$£¥€]\s*)?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)[.,]\d{2}(?:\s*(?:€|eur\b|\$|usd\b|£|gbp\b|chf\b))?/giu

/** The last price on a line (« TOTAL 3 ARTICLES 23,45 € » is 23,45). */
function lastPrice(line: string) {
  const prices = [...line.matchAll(PRICE)]
  const last = prices.at(-1)
  return last ? findAmount(last[0]) : null
}

/** The amount on a total line, or on the line under it. */
function totalOf(lines: readonly string[]) {
  for (const words of TOTAL_WORDS) {
    for (const [i, line] of lines.entries()) {
      if (!words.test(line) || NOT_TOTAL.test(line)) continue
      const found = lastPrice(line) ?? lastPrice(lines[i + 1] ?? '')
      if (found) return found
    }
  }
  return null
}

function merchantOf(lines: readonly string[]): string | null {
  const line = lines
    .slice(0, MERCHANT_LINES)
    .find(
      (text) =>
        (text.match(/\p{L}/gu) ?? []).length >= 3 && !NOT_MERCHANT.test(text),
    )
  return line ?? null
}

export function readReceipt(text: string, today: string): ImageReading {
  const lines = text.split(/\r?\n/).map(spaces).filter(Boolean)
  const total = totalOf(lines)
  if (!total) {
    return { payments: [], unreadable: ['Total introuvable sur le ticket'] }
  }
  const amount = total.amount.replace(/^[-−]/, '')
  return {
    payments: [
      {
        day: findReceiptDay(text, today) ?? today,
        amount,
        currency: total.currency,
        merchant: merchantOf(lines) ?? 'Ticket',
      },
    ],
    unreadable: [],
  }
}
