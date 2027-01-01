/**
 * A share or a fund being added to a PEA or a compte-titres (#1955, the
 * owner's « Un par un »): chosen in a search, then how many, and the price
 * of one when Capi does not know it. The same on the web and the phone.
 */

import { formatSignedRate, signedCents } from './accounts'
import { decimalToInput, parsePriceInput, rounded } from './crypto-format'
import { readQuantity, worthCents } from './holding'
import { isValidIsin, normalizeIsin, readPrice } from './positions'

export type TitleKind = 'share' | 'etf'

const KIND_NAMES: Record<TitleKind, string> = { share: 'Action', etf: 'ETF' }

/** A share or a fund, as the search gives it. */
export interface Title {
  isin: string
  name: string
  ticker: string | null
  /** Null for one that only the user's own list has. */
  kind: TitleKind | null
  /** The latest price known, exact decimal text in euros. */
  priceEur: string | null
}

/** What holds titles, inside a sentence: « Ton compte-titres ». */
export const TITLES_IN = {
  brokerage: 'PEA',
  securities: 'compte-titres',
} as const

/** Under what the search finds: the way to a title it does not know. */
export const BY_HAND = {
  name: 'Pas dans la liste\u00a0?',
  detail: 'Ajoute-le à la main',
} as const

/** The key that keeps a new title, where it says what it goes to. */
export const ADD_TITLE = {
  brokerage: 'Ajouter au PEA',
  securities: 'Ajouter au compte-titres',
} as const

/** The title chosen and what is typed about it. */
export interface TitleDraft {
  title: Title
  quantity: string
  /** What one is worth today. */
  price: string
  /** What one was paid, when the user says it. */
  paid: string
  /** The same as known already, exact: kept while `paid` is not touched. */
  heldCostEur: string | null
}

/** Under its name: « AIR · Action », « ETF », its code when it is all we know. */
export const titleCode = ({
  isin,
  ticker,
  kind,
}: Pick<Title, 'isin' | 'ticker' | 'kind'>): string =>
  [ticker, kind && KIND_NAMES[kind]].filter(Boolean).join(' · ') || isin

/** « 612,40 » as the price's field writes it, never under two decimals. */
export function priceInput(priceEur: string | null): string {
  if (priceEur === null) return ''
  const [whole, fraction = ''] = priceEur.split('.')
  return `${whole},${fraction.padEnd(2, '0')}`
}

/** An average has more decimals than one reads: « 453,6875 », then no more. */
const COST_DECIMALS = 4
function costInput(costEur: string | null): string {
  if (costEur === null) return ''
  const [whole, fraction = ''] = costEur.split('.')
  const short = rounded(whole, fraction, COST_DECIMALS)
  return priceInput(`${short.whole}.${short.fraction.replace(/0+$/, '')}`)
}

const paidOf = ({ paid, heldCostEur }: TitleDraft) =>
  heldCostEur !== null && paid === costInput(heldCostEur)
    ? heldCostEur
    : parsePriceInput(paid)

/** The title just chosen; with what is `held` of it when it is one of them. */
export const titleDraft = (
  title: Title,
  held?: { quantity: string; unitCostEur: string | null },
): TitleDraft => ({
  title,
  quantity: held ? decimalToInput(held.quantity) : '',
  price: priceInput(title.priceEur),
  paid: costInput(held?.unitCostEur ?? null),
  heldCostEur: held?.unitCostEur ?? null,
})

/** What may be left out, never half typed. */
const fits = (text: string, read: (text: string) => string | null) =>
  text.trim() === '' || read(text) !== null

/** What was won or lost: « +134,40 € · +8 % », alone on a free share. */
const gainOf = (cents: number, costCents: number) => ({
  cents,
  text: [
    signedCents(cents),
    costCents > 0 && formatSignedRate(cents / costCents),
  ]
    .filter(Boolean)
    .join(' · '),
})

/** What the draft says so far, and whether it can be kept. */
export function titleFigures(draft: TitleDraft) {
  const { quantity, price, paid } = draft
  const held = readQuantity(quantity)
  const priceEur = readPrice(price)
  const paidEur = paidOf(draft)
  /** What they are worth together; null while one of the two is missing. */
  const totalCents =
    held !== null && priceEur !== null ? worthCents(held, priceEur) : null
  const costCents =
    held !== null && paidEur !== null ? worthCents(held, paidEur) : null
  return {
    quantity: held,
    priceEur,
    totalCents,
    gain:
      totalCents !== null && costCents !== null
        ? gainOf(totalCents - costCents, costCents)
        : null,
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
    unitCostEur: paidOf(draft),
    ...(typed ? { priceEur } : {}),
  }
}

/** What is offered before a word is typed, and what a search shows at once. */
const OFFERED = 7
const SHOWN = 12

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
  kind: null,
  priceEur: null,
})
