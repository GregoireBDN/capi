import { findAmount } from '#/common/printed/printed-amount'

/**
 * What the phone sends as text (#1018), read before any amount is parsed:
 * a phrase said to Siri or typed (« 8 € café », « café 8 », « 12,5
 * boulangerie »), or the Apple Pay automation's text (amount, merchant and
 * card, one per line). Nothing here parses a number: the amount stays the
 * text it was (`12,5`), read to cents by `readCapturedAmount`, never
 * through a float.
 */
export interface PhoneText {
  /** The amount as said or written, without its currency (`12,5`, `-8`). */
  amount: string
  /** ISO code; `EUR` unless the text names another currency. */
  currency: string
  merchant: string
  /** The card the phone named (Apple Pay), else null. */
  card: string | null
}

/** Little words left before the merchant (« 8 € au café », « chez Paul »). */
const LEADING_WORDS = /^(?:chez|au|aux|à la|à l'|à|a|pour|de|du|des)\s+/i

/** Spaces of every kind, as one plain space. */
const spaces = (text: string) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim()

/** The merchant: what is left, without stray punctuation or little words. */
function merchantOf(rest: string): string {
  const cleaned = spaces(rest)
    .replace(/^[\s,.;:!?·•–—-]+|[\s,.;:!?·•–—-]+$/g, '')
    .replace(LEADING_WORDS, '')
    .trim()
  return cleaned.charAt(0).toLocaleUpperCase('fr-FR') + cleaned.slice(1)
}

/**
 * A phrase said to Siri or typed: one amount, the rest is the merchant.
 * Null when there is no amount or nothing else (« 8 € » alone).
 */
export function readPhrase(text: string): PhoneText | null {
  const phrase = spaces(text)
  const found = findAmount(phrase)
  if (!found) return null
  const merchant = merchantOf(
    `${phrase.slice(0, found.start)} ${phrase.slice(found.end)}`,
  )
  if (!merchant) return null
  return {
    amount: found.amount,
    currency: found.currency,
    merchant,
    card: null,
  }
}

/**
 * The Apple Pay automation's text: the amount (as the phone writes it,
 * `12,40 €` or `€12.40`), the merchant and the card, one per line. A
 * missing merchant reads « Apple Pay »; null without an amount.
 */
export function readWalletText(text: string): PhoneText | null {
  const [amountLine = '', merchantLine = '', cardLine = ''] = text
    .split(/\r?\n/)
    .map(spaces)
    .filter((line) => line !== '')
  const found = findAmount(amountLine)
  if (!found) return null
  // The line holds the amount alone: anything else is not an amount.
  const leftover = spaces(
    `${amountLine.slice(0, found.start)} ${amountLine.slice(found.end)}`,
  )
  if (leftover !== '') return null
  return {
    amount: found.amount,
    currency: found.currency,
    merchant: merchantLine || 'Apple Pay',
    card: cardLine || null,
  }
}
