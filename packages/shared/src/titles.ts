/**
 * A share or a fund being added to a PEA or a compte-titres (#1955, the
 * owner's « Un par un »): chosen in a search, then how many, and the price
 * of one when Capi does not know it. The same on the web and the phone.
 */

import { decimalToInput, parsePriceInput } from './crypto-format'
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
  /** What one is worth today. */
  price: string
  /** What one was paid, when the user says it. */
  paid: string
}

/** « 612,40 » as the price's field writes it, never under two decimals. */
export function priceInput(priceEur: string | null): string {
  if (priceEur === null) return ''
  const [whole, fraction = ''] = priceEur.split('.')
  return `${whole},${fraction.padEnd(2, '0')}`
}

/** The title just chosen; with what is `held` of it when it is one of them. */
export const titleDraft = (
  title: Title,
  held?: { quantity: string; unitCostEur: string | null },
): TitleDraft => ({
  title,
  quantity: held ? decimalToInput(held.quantity) : '',
  price: priceInput(title.priceEur),
  paid: priceInput(held?.unitCostEur ?? null),
})

/** What may be left out, never half typed. */
const fits = (text: string, read: (text: string) => string | null) =>
  text.trim() === '' || read(text) !== null

/** What the draft says so far, and whether it can be kept. */
export function titleFigures({ quantity, price, paid }: TitleDraft) {
  const held = readQuantity(quantity)
  const priceEur = readPrice(price)
  return {
    quantity: held,
    priceEur,
    /** What they are worth together; null while one of the two is missing. */
    totalCents:
      held !== null && priceEur !== null ? worthCents(held, priceEur) : null,
    // A share received for free was paid 0 €; none is worth 0 €.
    ready:
      held !== null && fits(price, readPrice) && fits(paid, parsePriceInput),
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
    unitCostEur: parsePriceInput(draft.paid),
    ...(typed ? { priceEur } : {}),
  }
}

/** What is offered before a word is typed, and what a search shows at once. */
const OFFERED = 5
const SHOWN = 8

/** The titles shown of those `found`; the rest comes with more letters. */
export const titlesShown = <T>(found: readonly T[], typed: string): T[] =>
  found.slice(0, typed.trim() === '' ? OFFERED : SHOWN)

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
