/*
 * The export guides (#1593, #1594): for a bank, the few screens that lead to
 * the file Capi reads, each one drawn from a handful of pieces with one of
 * them ringed. Static: nothing here is fetched, no bank site is called or
 * framed. A drawing is never a copy: the bank's colour and its menu words,
 * no logo (the bank's sits beside its name, from `bank-logos.ts`).
 *
 * A new bank is one file in `bank-guides/`, listed in `BANK_GUIDES` (its
 * ticket under #1593); the spec beside this file says what each must hold.
 */

import { BNP_PARIBAS } from './bank-guides/bnp-paribas'
import { BOURSOBANK } from './bank-guides/boursobank'
import { BANQUE_POPULAIRE, CAISSE_EPARGNE } from './bank-guides/bpce'
import { CIC } from './bank-guides/cic'
import { CREDIT_AGRICOLE } from './bank-guides/credit-agricole'
import { CREDIT_MUTUEL } from './bank-guides/credit-mutuel'
import { LA_BANQUE_POSTALE } from './bank-guides/la-banque-postale'
import { LCL } from './bank-guides/lcl'
import { N26 } from './bank-guides/n26'
import { REVOLUT } from './bank-guides/revolut'
import { TRADE_REPUBLIC } from './bank-guides/trade-republic'
import { WISE } from './bank-guides/wise'
import type {
  BankGuide,
  GuidePath,
  GuidePlace,
  GuideRing,
} from './bank-guides/types'

export type * from './bank-guides/types'

/** In the order of the alphabet, as « Ta banque ? » lists them. */
export const BANK_GUIDES: readonly BankGuide[] = [
  BANQUE_POPULAIRE,
  BNP_PARIBAS,
  BOURSOBANK,
  CAISSE_EPARGNE,
  CIC,
  CREDIT_AGRICOLE,
  CREDIT_MUTUEL,
  LA_BANQUE_POSTALE,
  LCL,
  N26,
  REVOLUT,
  TRADE_REPUBLIC,
  WISE,
]

/** The list « Ta banque ? » gets a search from this many banks. */
export const GUIDE_SEARCH_FROM = 8

const PLACE_WORDS: Record<GuidePlace, string> = {
  site: 'Sur le site',
  app: 'Dans l’appli',
}

/** The places a bank exports from, in the order of its paths. */
export function guidePlaces(guide: BankGuide): readonly GuidePlace[] {
  return guide.paths.map((path) => path.place)
}

/** Asked for every bank, in this order. */
export const GUIDE_PLACES: readonly GuidePlace[] = ['site', 'app']

/**
 * Said under a place the guide has no steps for: the one it goes through
 * instead. Never that the bank has no export there: nobody checked.
 */
export function guideDetour(
  guide: BankGuide,
  place: GuidePlace,
): string | undefined {
  const { place: through } = guidePath(guide, place)
  if (through === place) return undefined
  return through === 'site' ? 'Passe par le site' : 'Passe par l’appli'
}

/** Said at once, under the bank's name: where its export is. */
export function guidePlaceWords(guide: BankGuide): string {
  const places = guidePlaces(guide)
  return places.length > 1 ? 'Site ou appli' : PLACE_WORDS[places[0] ?? 'site']
}

/**
 * The bank's path for a place; its first one when it has none there (a
 * bank that exports from its site alone, asked from a phone).
 */
export function guidePath(guide: BankGuide, place: GuidePlace): GuidePath {
  // The spec holds every bank to one path at least.
  return guide.paths.find((one) => one.place === place) ?? guide.paths[0]
}

/** A place in words: the row to choose it, and the pill over its steps. */
export function guidePlaceWord(place: GuidePlace): string {
  return PLACE_WORDS[place]
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * The guide of an account's bank, found on whole words (« CIC Est » is
 * CIC), null when the bank has none yet or the account names no bank.
 */
export function bankGuideFor(
  bankName: string | null | undefined,
): BankGuide | null {
  const name = plain(bankName ?? '')
  if (!name) return null
  const padded = ` ${name} `
  return (
    BANK_GUIDES.find((guide) =>
      guide.aliases.some((alias) => padded.includes(` ${alias} `)),
    ) ?? null
  )
}

/** The banks whose name or other names hold what was typed. */
export function searchBankGuides(typed: string): readonly BankGuide[] {
  const query = plain(typed)
  if (!query) return BANK_GUIDES
  return BANK_GUIDES.filter((guide) =>
    [guide.name, ...guide.aliases].some((name) => plain(name).includes(query)),
  )
}

/** How many screens a path has: the bank's, then Capi's own. */
export function guideLength(path: GuidePath): number {
  return path.steps.length + 1
}

/** Whether a path has a quiet line: all its screens then keep its room. */
export function guideHasHint(path: GuidePath | null): boolean {
  return path?.steps.some((step) => step.hint !== undefined) ?? false
}

/** Whether a piece, or one of its entries, is the screen's ringed place. */
export function isRinged(ring: GuideRing, index: number, item?: number) {
  return (
    ring.at === 'body' &&
    ring.index === index &&
    (ring.item === undefined || ring.item === item)
  )
}

function luminance(color: string): number {
  const channel = (at: number) => {
    const value = Number.parseInt(color.slice(at, at + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** White or near-black, whichever reads better on the bank's colour. */
export function guideInk(color: string): '#ffffff' | '#1d1d1b' {
  const light = luminance(color)
  // Contrast with white against contrast with the dark ink.
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.062 ? '#ffffff' : '#1d1d1b'
}

/** Whether nobody holding an account there has followed the path yet. */
export function guideToConfirm(path: GuidePath): boolean {
  return path.checkedOn === null
}
