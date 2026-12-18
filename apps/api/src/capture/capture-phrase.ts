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

/** Currency signs and words the phone writes, as ISO codes. */
const CURRENCY_WORDS: Record<string, string> = {
  '€': 'EUR',
  eur: 'EUR',
  euro: 'EUR',
  euros: 'EUR',
  $: 'USD',
  usd: 'USD',
  dollar: 'USD',
  dollars: 'USD',
  '£': 'GBP',
  gbp: 'GBP',
  livre: 'GBP',
  livres: 'GBP',
  chf: 'CHF',
  franc: 'CHF',
  francs: 'CHF',
  '¥': 'JPY',
  jpy: 'JPY',
  yen: 'JPY',
  yens: 'JPY',
}

/** A number as French and English phones write it: `8`, `12,5`, `1 234,56`, `-3.20`. */
const NUMBER = String.raw`[-−]?\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?|[-−]?\d+(?:[.,]\d{1,2})?`
const SIGN = String.raw`€|\$|£|¥`
const WORD = String.raw`euros?|eur|usd|dollars?|gbp|livres?|chf|francs?|jpy|yens?`

/** The amount, with a currency before or after it when there is one. */
const AMOUNT = new RegExp(
  String.raw`(?<![\p{L}\d.,])(?:(?<before>${SIGN}|(?:${WORD})(?=\s))\s*)?(?<number>${NUMBER})(?:\s*(?<after>${SIGN}|(?:${WORD})(?![\p{L}]))(?:\s+(?<cents>\d{2})(?![\d.,]))?)?(?![\p{L}\d])`,
  'giu',
)

/** Little words left before the merchant (« 8 € au café », « chez Paul »). */
const LEADING_WORDS = /^(?:chez|au|aux|à la|à l'|à|a|pour|de|du|des)\s+/i

/** Spaces of every kind, as one plain space. */
const spaces = (text: string) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim()

const currencyOf = (word: string | undefined): string | null =>
  word ? (CURRENCY_WORDS[word.toLowerCase()] ?? null) : null

interface FoundAmount {
  amount: string
  currency: string
  start: number
  end: number
}

/**
 * The phrase's amount: the first number with a currency, else the first
 * number. Null when the text has no number.
 */
export function findAmount(text: string): FoundAmount | null {
  let first: FoundAmount | null = null
  for (const match of text.matchAll(AMOUNT)) {
    const groups = match.groups ?? {}
    const marked = currencyOf(groups.before) ?? currencyOf(groups.after)
    // « 8 € 50 »: the cents said after the currency, on a whole number.
    const number = groups.number.replace(/−/g, '-')
    const found = {
      amount:
        groups.cents && !/[.,]/.test(number)
          ? `${number},${groups.cents}`
          : number,
      currency: marked ?? 'EUR',
      start: match.index,
      end: match.index + match[0].length,
    }
    if (marked) return found
    first ??= found
  }
  return first
}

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
