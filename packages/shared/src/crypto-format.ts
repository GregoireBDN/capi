import { maskAmount } from './discreet'
import { MINUTE_MS } from './durations'

/**
 * Crypto quantities and prices are exact decimal strings (`"0.12345678"`).
 * They are parsed and printed as text, never through a JS float. The digits
 * are laid out here by hand, as `Intl` does in French: the iPhone's
 * JavaScript engine (Hermes) reads a numeric string as a float first.
 */

/** Same bounds as the API (`numeric(38, 18)` and `numeric(38, 12)`). */
const QUANTITY = { integer: 20, scale: 18 }
const PRICE = { integer: 26, scale: 12 }

/** What `Intl` puts between thousands, and before « € », in French. */
const THOUSANDS = '\u202f'
const BEFORE_UNIT = '\u00a0'

/** A decimal string as its sign, its whole digits and its decimals. */
function digitsOf(value: string) {
  const negative = value.startsWith('-')
  const [whole, fraction = ''] = value.replace(/^[-+]/, '').split('.')
  return { negative, whole: whole.replace(/^0+(?=\d)/, '') || '0', fraction }
}

/** Rounds half away from zero to `places` decimals, exactly. */
export function rounded(whole: string, fraction: string, places: number) {
  if (fraction.length <= places) return { whole, fraction }
  const up = fraction[places] >= '5' ? 1n : 0n
  const kept = (BigInt(whole + fraction.slice(0, places)) + up)
    .toString()
    .padStart(places + 1, '0')
  return {
    whole: kept.slice(0, kept.length - places),
    fraction: kept.slice(kept.length - places),
  }
}

/** « 1 234,5 »: thousands apart, a decimal comma, no minus on a zero. */
function written(negative: boolean, whole: string, fraction: string): string {
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS)
  const text = fraction === '' ? grouped : `${grouped},${fraction}`
  return negative && /[1-9]/.test(text) ? `-${text}` : text
}

const QUANTITY_DECIMALS = 8

/** `"1234.123456789"` → `1 234,12345679` (up to 8 decimals). */
export function formatQuantity(quantity: string): string {
  const { negative, whole, fraction } = digitsOf(quantity)
  const cut = rounded(whole, fraction, QUANTITY_DECIMALS)
  return written(negative, cut.whole, cut.fraction.replace(/0+$/, ''))
}

/** `0.100000000000000000` → `0,1`: every decimal, never a float. */
function quantityText(quantity: string): string {
  const [whole, fraction = ''] = quantity.split('.')
  const trimmed = fraction.replace(/0+$/, '')
  return trimmed === '' ? whole : `${whole},${trimmed}`
}

/** « 0,1 BTC ». */
export function coins(item: { quantity: string; symbol: string }): string {
  return `${quantityText(item.quantity)} ${item.symbol}`
}

const CENTS = 2
/** Under 1 €, a price keeps this many digits from its first one. */
const SMALL_PRICE_DIGITS = 4

/** Price per unit: cents above 1 €, 4 significant digits below (`0,0001234 €`). */
export function formatPrice(priceEur: string): string {
  const { negative, whole, fraction } = digitsOf(priceEur)
  const first = fraction.search(/[1-9]/)
  // « 0 » alone is an amount in cents; « 0.000… » is a small price.
  const small = whole === '0' && priceEur !== '0'
  let cut = { whole, fraction: '' }
  if (small && first >= 0) {
    cut = rounded(whole, fraction, first + SMALL_PRICE_DIGITS)
    cut.fraction = cut.fraction.replace(/0+$/, '')
  } else if (!small) {
    cut = rounded(whole, fraction, CENTS)
    cut.fraction = cut.fraction.padEnd(CENTS, '0')
  }
  return maskAmount(
    `${written(negative, cut.whole, cut.fraction)}${BEFORE_UNIT}€`,
  )
}

function parseDecimalInput(
  text: string,
  { integer, scale }: { integer: number; scale: number },
): string | null {
  const compact = text.replace(/\s/g, '')
  const match = /^(\d+)(?:[.,](\d*))?$/.exec(compact)
  if (!match) return null
  const whole = match[1].replace(/^0+(?=\d)/, '')
  const fraction = (match.at(2) ?? '').replace(/0+$/, '')
  if (whole.length > integer || fraction.length > scale) return null
  return fraction === '' ? whole : `${whole}.${fraction}`
}

/** `1 234,5` / `0.5` → `"1234.5"`, or null (≤ 20 digits, ≤ 18 decimals). */
export function parseQuantityInput(text: string): string | null {
  return parseDecimalInput(text, QUANTITY)
}

/** `0,000123` → `"0.000123"`, or null (≤ 12 decimals). */
export function parsePriceInput(text: string): string | null {
  return parseDecimalInput(text, PRICE)
}

/** `"0.5"` → `0,5`, for an input field. */
export function decimalToInput(value: string): string {
  return value.replace('.', ',')
}

/** `à l’instant`, `il y a 3 min`, `il y a 2 h`, `il y a 4 j`. */
export function formatPriceAge(fetchedAt: string, now: Date): string {
  const minutes = Math.floor(
    (now.getTime() - Date.parse(fetchedAt)) / MINUTE_MS,
  )
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  return `il y a ${Math.floor(hours / 24)} j`
}

/**
 * Exact sum of non-negative decimal strings (`["0.9", "0.15"]` → `"1.05"`),
 * with BigInt: the quantities of one asset on several chains.
 */
export function sumQuantities(values: readonly string[]): string {
  const scale = Math.max(0, ...values.map((v) => v.split('.')[1]?.length ?? 0))
  const total = values.reduce((sum, value) => {
    const [whole, fraction = ''] = value.split('.')
    return sum + BigInt(whole + fraction.padEnd(scale, '0'))
  }, 0n)
  if (scale === 0) return total.toString()
  const digits = total.toString().padStart(scale + 1, '0')
  const whole = digits.slice(0, -scale)
  const fraction = digits.slice(-scale).replace(/0+$/, '')
  return fraction === '' ? whole : `${whole}.${fraction}`
}
