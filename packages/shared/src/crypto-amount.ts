import { parseAmountToCents } from './amounts'
import type { CryptoCoin } from './crypto-add'
import { formatPrice, parsePriceInput } from './crypto-format'
import { readQuantity, worthCents } from './holding'

/** What « Combien tu en as ? » has typed (#1954). */
export interface CoinAmountTyped {
  quantity: string
  /** One coin's price, asked only when none is known. */
  price: string
  /** « Payé en tout », never needed. */
  paid: string
}

export interface CoinAmount {
  /** Exact decimal; null while there is nothing to add. */
  quantity: string | null
  /** One coin's price: the one known, else the one typed. */
  priceEur: string | null
  /** The typed price, to keep with the coin; null when one was known. */
  typedPriceEur: string | null
  totalCents: number | null
  paidCents: number | null
  ready: boolean
}

/** What is typed, read: nothing is rounded but the total shown. */
export function readCoinAmount(
  typed: CoinAmountTyped,
  known: string | null,
): CoinAmount {
  const quantity = readQuantity(typed.quantity)
  const typedPriceEur = known === null ? parsePriceInput(typed.price) : null
  const priceEur = known ?? typedPriceEur
  const paid = typed.paid.trim()
  const paidCents = paid === '' ? null : parseAmountToCents(paid)
  return {
    quantity,
    priceEur,
    typedPriceEur,
    totalCents: quantity && priceEur ? worthCents(quantity, priceEur) : null,
    paidCents,
    ready: quantity !== null && (paid === '' || paidCents !== null),
  }
}

/** What a coin is, under its name: « 1 BTC = 92 450,00 € », or « BTC ». */
export const coinDetail = (symbol: string, known: string | null) => {
  const unit = symbol.toUpperCase()
  return known === null ? unit : `1\u00a0${unit} = ${formatPrice(known)}`
}

/** The line the API keeps, what it had of its own (note, place) untouched. */
export const coinLine = (
  coin: CryptoCoin,
  { paidCents }: CoinAmount,
  had?: { location: string; note: string | null },
) => ({
  assetId: coin.id,
  symbol: coin.symbol.toUpperCase(),
  name: coin.name,
  location: had?.location ?? '',
  investedCents: paidCents,
  note: had?.note ?? null,
})
