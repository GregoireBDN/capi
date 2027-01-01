/**
 * A share or a fund being added to a PEA or a compte-titres (#1955, the
 * owner's « Un par un »): chosen in a search, then how many, and the price
 * of one when Capi does not know it. The same on the web and the phone.
 */

import { decimalToInput } from './crypto-format'
import { readQuantity, worthCents } from './holding'
import { isValidIsin, normalizeIsin, readPrice } from './positions'

/** A share or a fund, as the search gives it. */
export interface Title {
  isin: string
  name: string
  ticker: string | null
  /** The latest price known, exact decimal text in euros. */
  priceEur: string | null
}

/** The title chosen and what is typed about it. */
export interface TitleDraft {
  title: Title
  quantity: string
  price: string
}

/** « 612,40 » as the price's field writes it, never under two decimals. */
export function priceInput(priceEur: string | null): string {
  if (priceEur === null) return ''
  const [whole, fraction = ''] = priceEur.split('.')
  return `${whole},${fraction.padEnd(2, '0')}`
}

/** The title just chosen; with the `quantity` held when it is one of them. */
export const titleDraft = (title: Title, quantity?: string): TitleDraft => ({
  title,
  quantity: quantity === undefined ? '' : decimalToInput(quantity),
  price: priceInput(title.priceEur),
})

/** What the draft says so far, and whether it can be kept. */
export function titleFigures({ quantity, price }: TitleDraft) {
  const held = readQuantity(quantity)
  const priceEur = readPrice(price)
  return {
    quantity: held,
    priceEur,
    /** What they are worth together; null while one of the two is missing. */
    totalCents:
      held !== null && priceEur !== null ? worthCents(held, priceEur) : null,
    // A price may be left out, never half typed.
    ready: held !== null && (price.trim() === '' || priceEur !== null),
  }
}

/**
 * What the API keeps of a draft that is ready. The price goes only when it
 * was typed: one already known is not the user's own of the day.
 */
export function titleBody(draft: TitleDraft) {
  const { quantity, priceEur } = titleFigures(draft)
  const typed = priceEur !== null && priceEur !== draft.title.priceEur
  return {
    name: draft.title.name,
    quantity: quantity!,
    ...(typed ? { priceEur } : {}),
  }
}

/** What was searched, put where it goes: an ISIN is its code. */
export function handTitleStart(searched: string): {
  name: string
  isin: string
} {
  const isin = normalizeIsin(searched)
  return isValidIsin(isin)
    ? { name: '', isin }
    : { name: searched.trim(), isin: '' }
}

export interface HandTitleErrors {
  name?: string
  isin?: string
}

/** What is missing from a title no list knows, typed by hand. */
export function handTitleErrors(typed: {
  name: string
  isin: string
}): HandTitleErrors {
  const errors: HandTitleErrors = {}
  if (typed.name.trim() === '') errors.name = 'Écris son nom'
  const isin = normalizeIsin(typed.isin)
  if (isin === '') errors.isin = 'Écris son code'
  else if (!isValidIsin(isin)) errors.isin = 'Ce code n’existe pas, vérifie-le'
  return errors
}

/** The title typed by hand, once it has no error. */
export const handTitle = (typed: { name: string; isin: string }): Title => ({
  isin: normalizeIsin(typed.isin),
  name: typed.name.trim(),
  ticker: null,
  priceEur: null,
})
