/**
 * The prices of a PEA's or a compte-titres' titles typed by hand, all in one
 * panel (#1990), one title after the other like « Mes soldes »: the same on
 * the web and the phone.
 */

import { walkSaves } from './badge-walk'
import { plural } from './plural'
import { readPrice } from './positions'

export const PRICES = {
  /** The key of the account's page. */
  open: 'Mettre à jour les prix',
  /** Under the title's name: what the figure is. */
  gesture: 'Prix d’aujourd’hui',
  wrong: 'Prix invalide (ex. 498,32)',
  failed: 'Prix pas enregistrés, réessaie',
} as const

/** What was typed for each title, by ISIN. */
export type TypedPrices = Readonly<Record<string, string | undefined>>

/** The titles whose price does not come by itself: what the panel asks for. */
export const pricedByHand = <TLine extends { priceSource: string | null }>(
  lines: readonly TLine[],
): TLine[] => lines.filter(({ priceSource }) => priceSource !== 'provider')

/**
 * What was typed so far, on the title at `current`: the prices to save in the
 * titles' order, the titles done (a ✓), those whose text is no price, and
 * whether the key saves or goes to the next. A title passed over keeps its
 * price.
 */
export function pricesWalk(
  lines: readonly { isin: string }[],
  typed: TypedPrices,
  current: number,
) {
  const prices: { isin: string; priceEur: string }[] = []
  const done = new Set<string>()
  const wrong = new Set<string>()
  for (const { isin } of lines) {
    const text = typed[isin]?.trim() ?? ''
    if (text === '') continue
    done.add(isin)
    const priceEur = readPrice(text)
    if (priceEur === null) wrong.add(isin)
    else prices.push({ isin, priceEur })
  }
  return {
    prices,
    done,
    wrong,
    saves: walkSaves(
      lines.map(({ isin }) => isin),
      done,
      current,
    ),
    /** Something to save, and every text is a price. */
    ready: prices.length > 0 && wrong.size === 0,
  }
}

/** « 3 prix à jour » */
export const pricesSaved = (count: number): string =>
  `${plural(count, 'prix', 'prix')} à jour`
