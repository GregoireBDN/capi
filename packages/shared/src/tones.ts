import type { AccountKind } from './dashboard'
import type { FlowBlockKey, FlowSourceKey } from './money-flow'
import type { WorthSquare } from './net-worth'
import type { RecurringSection } from './recurring'

/**
 * Which colour each thing takes (#1723), the families of the categories
 * (`FAMILY_COLORS`, #1722) said with the charts' tokens, light and dark. The
 * web and the phone read it here, so a thing has one colour everywhere.
 */
export type FamilyTone =
  /** Blue: home, cash, everything together. */
  | 'chart1'
  /** Orange: eating, the everyday. */
  | 'chart2'
  /** Pink: leisure and oneself, subscriptions. */
  | 'chart5'
  /** Green: money in. */
  | 'chart6'
  /** Violet: money invested. */
  | 'chart7'

/**
 * An account: the cash blue and what is invested violet, as the two gauges of
 * Patrimoine; a card for one use takes that use's colour. Its icon tells it
 * from the others.
 */
export const ACCOUNT_TONES: Record<AccountKind, FamilyTone> = {
  checking: 'chart1',
  savings: 'chart1',
  meal_voucher: 'chart2',
  gift_card: 'chart5',
  brokerage: 'chart7',
  securities: 'chart7',
  life_insurance: 'chart7',
  employee_savings: 'chart7',
  crypto: 'chart7',
}

/**
 * An item's mark on Abonnements, its panels and the search: one blue
 * whatever its section (#1878, the owner: « il y a trop de couleurs »); an
 * income stays green.
 */
export const SECTION_TONES: Record<
  RecurringSection | 'incomes',
  'primary' | 'chart6'
> = {
  subscription: 'primary',
  fixed: 'primary',
  variable: 'primary',
  incomes: 'chart6',
}

/** Where the money of Répartition comes from (#998). */
export const FLOW_SOURCE_TONES: Record<FlowSourceKey, FamilyTone> = {
  income: 'chart6',
  reserves: 'chart1',
  balance: 'chart1',
}

/** Where it goes. */
export const FLOW_BLOCK_TONES: Record<FlowBlockKey, FamilyTone> = {
  fixed: 'chart1',
  subscriptions: 'chart5',
  saved: 'chart7',
  everyday: 'chart2',
  left: 'chart6',
}

/** What a square keeps of its colour, the largest first; the rest is black. */
const SQUARE_SHADES = [1, 0.84, 0.7, 0.58, 0.48]

/**
 * How deep each square of Patrimoine is: several types share one colour, so
 * the smaller ones are darker shades of it, on which white words still read.
 */
export function squareShades(squares: readonly WorthSquare[]): number[] {
  const seen = new Map<FamilyTone, number>()
  return squares.map(({ key }) => {
    if (key === 'others') return 1
    const tone = ACCOUNT_TONES[key]
    const rank = seen.get(tone) ?? 0
    seen.set(tone, rank + 1)
    return SQUARE_SHADES[Math.min(rank, SQUARE_SHADES.length - 1)]
  })
}

/**
 * The colour of an answer of Capi (#1724) about nothing in particular: a page,
 * a shop, every account. Any other takes its subject's, on its mark, its chart
 * and its bar alike.
 */
export const ANSWER_TONE: FamilyTone = 'chart1'
