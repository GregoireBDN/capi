/**
 * More of a title bought, or some sold (#1956), on the page of a PEA or a
 * compte-titres: how many, and the price of one. The same on the web and
 * the phone; the API computes what is left and what one costs on average.
 */

import { formatQuantity } from './crypto-format'
import { addQuantities, readQuantity, worthCents } from './holding'
import { readPrice } from './positions'
import { priceInput } from './titles'

export type TradeSide = 'buy' | 'sell'

/** The words of each, the keys' and the panel's. */
export const TRADE_WORDS: Record<TradeSide, { name: string; price: string }> = {
  buy: { name: 'Acheté', price: 'Payé par titre' },
  sell: { name: 'Vendu', price: 'Vendu par titre' },
}

/** What is typed: a quantity and a price, as their fields write them. */
export interface TradeDraft {
  side: TradeSide
  quantity: string
  price: string
}

/** Nothing typed yet; the latest price known is offered. */
export const tradeDraft = (
  side: TradeSide,
  line: { priceEur: string | null },
): TradeDraft => ({ side, quantity: '', price: priceInput(line.priceEur) })

/** How many there will be, said as one reads it; how many there are before. */
function afterText(side: TradeSide, held: string, left: string | null) {
  if (left === null || left.startsWith('-'))
    return `Tu en as ${formatQuantity(held)}`
  if (left === '0') return 'Il ne t’en restera plus'
  return side === 'buy'
    ? `Tu en auras ${formatQuantity(left)}`
    : `Il t’en restera ${formatQuantity(left)}`
}

/** What the draft says so far of a title held, and whether it can be kept. */
export function tradeFigures(
  { side, quantity, price }: TradeDraft,
  held: string,
) {
  const moved = readQuantity(quantity)
  const unitPriceEur = readPrice(price)
  const left =
    moved === null
      ? null
      : addQuantities(held, side === 'buy' ? moved : `-${moved}`)
  const tooMany = left?.startsWith('-') ?? false
  return {
    quantity: moved,
    unitPriceEur,
    totalCents:
      moved !== null && unitPriceEur !== null
        ? worthCents(moved, unitPriceEur)
        : null,
    /** « Tu en auras 17 »; « Tu en as 12 » before a quantity is typed. */
    after: afterText(side, held, left),
    /** More sold than there are: what to say. */
    refusal: tooMany ? 'C’est plus que ce que tu as' : null,
    ready: moved !== null && unitPriceEur !== null && !tooMany,
  }
}

/** What the API takes of a draft that is ready. */
export function tradeBody(draft: TradeDraft, held: string) {
  const { quantity, unitPriceEur } = tradeFigures(draft, held)
  return {
    side: draft.side,
    quantity: quantity!,
    unitPriceEur: unitPriceEur!,
  }
}
