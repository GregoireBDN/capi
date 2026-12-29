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

const currencyOf = (word: string | undefined): string | null =>
  word ? (CURRENCY_WORDS[word.toLowerCase()] ?? null) : null

export interface FoundAmount {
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
