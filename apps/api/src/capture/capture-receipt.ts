import { findReceiptDay } from '#/common/printed/printed-days'
import { receiptTotal, spaces } from '#/common/printed/printed-receipt'
import type { ImageReading } from './capture-screen'

/**
 * The text iOS reads from a photo of a receipt (#1020), turned into one
 * payment: the merchant from the top, the total from the line that says
 * it (« À payer », « Total TTC », « CB »…), the day printed on it. A
 * receipt of several amounts without such a line gives nothing: the total
 * is never guessed. Pure: no I/O and no logging.
 */

/** Lines at the top that are not the merchant's name. */
const NOT_MERCHANT =
  /ticket|bienvenue|merci|re[çc]u|facture|caisse|t[ée]l|siret|siren|www\.|https?:|@|\b\d{5}\b|^\W*$/iu

/** How many top lines may hold the merchant's name. */
const MERCHANT_LINES = 5

/** Whether the text reads like a receipt rather than a bank app. */
export const looksLikeReceipt = (text: string): boolean =>
  /\btotal\b|[àa]\s+payer|\btva\b|ticket|caisse|rendu/iu.test(text)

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
  const total = receiptTotal(lines)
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
