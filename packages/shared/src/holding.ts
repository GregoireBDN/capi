/**
 * How many of a share, a fund or a coin one holds (#1955): the one big
 * figure typed after choosing it, on the web and the phone, and what it is
 * worth. Quantities and prices are exact decimal text, never a float;
 * amounts integer cents.
 */

import {
  formatPrice,
  formatQuantity,
  parseQuantityInput,
} from './crypto-format'

/** A quantity as it is typed: digits, one comma, up to 18 decimals. */
const TYPED = /^[\d\s]{0,20}(?:,\d{0,18})?$/u

/** What is typed, kept with a comma; null when it is no quantity. */
export function typedQuantity(text: string): string | null {
  const next = text.replace('.', ',')
  return TYPED.test(next) ? next : null
}

/** The typed quantity as an exact decimal string, null unless above zero. */
export function readQuantity(text: string): string | null {
  const quantity = parseQuantityInput(text)
  return quantity !== null && /[1-9]/.test(quantity) ? quantity : null
}

/** A decimal string as a whole number and how many decimals it had. */
function scaled(value: string) {
  const [whole, fraction = ''] = value.split('.')
  return { digits: BigInt(whole + fraction), places: fraction.length }
}

/** a + b, exact; `-…` for what is taken away, and below zero. */
export function addQuantities(a: string, b: string): string {
  const [one, other] = [scaled(a), scaled(b)]
  const places = Math.max(one.places, other.places)
  const at = ({ digits, places: own }: typeof one) =>
    digits * 10n ** BigInt(places - own)
  const sum = at(one) + at(other)
  const text = String(sum < 0n ? -sum : sum).padStart(places + 1, '0')
  const whole = text.slice(0, text.length - places)
  const fraction = text.slice(text.length - places).replace(/0+$/, '')
  return `${sum < 0n ? '-' : ''}${whole}${fraction && `.${fraction}`}`
}

/** quantity × price in cents, half to even: the API's own rule. */
export function worthCents(quantity: string, priceEur: string): number {
  const a = scaled(quantity)
  const b = scaled(priceEur)
  const divisor = 10n ** BigInt(a.places + b.places)
  const cents = a.digits * b.digits * 100n
  const down = cents / divisor
  const twice = (cents % divisor) * 2n
  const up = twice > divisor || (twice === divisor && down % 2n === 1n)
  return Number(up ? down + 1n : down)
}

/** Its unit in words: « titre » under two, « titres » from two. */
export function titlesWord(quantity: string | null): string {
  const whole = quantity === null ? 0 : Number(quantity.split('.')[0])
  return whole >= 2 ? 'titres' : 'titre'
}

/** « 5 × 612,40 € »; without a price, « 5 titres ». */
export function heldText(quantity: string, priceEur: string | null): string {
  const held = formatQuantity(quantity)
  return priceEur === null
    ? `${held} ${titlesWord(quantity)}`
    : `${held} × ${formatPrice(priceEur)}`
}
