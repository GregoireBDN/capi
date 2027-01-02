/**
 * What the panel of a title held in a PEA or a compte-titres says (#1956),
 * the same on the web and the phone: its name, what it is worth, what was
 * won, then how many and what was paid, a line each; its price apart, since
 * it can be changed.
 */

import { formatPrice, formatQuantity } from './crypto-format'
import { formatCents } from './money'
import type { PanelFact } from './panel-facts'
import { formatShortDay } from './period'
import { lineShare, shortName } from './positions'
import type { PositionLine } from './positions'
import { gainOf, titleCode, TITLES_IN } from './titles'
import type { Title } from './titles'

/** What the rules read of a title held. */
export interface HeldTitle extends PositionLine, Pick<Title, 'kind'> {
  quantity: string
  unitCostEur: string | null
  priceEur: string | null
  /** `YYYY-MM-DD` */
  priceDay: string | null
}

/** « 49,1 % du PEA »; nothing for the only one, nor without a price. */
function shareText(
  cents: number | null,
  totalCents: number,
  where: keyof typeof TITLES_IN,
) {
  if (cents === null || totalCents <= 0 || cents >= totalCents) return null
  return `${lineShare(cents, totalCents)} du ${TITLES_IN[where]}`
}

export function titleCard(
  line: HeldTitle,
  account: {
    /** What all the titles and the cash are worth. */
    totalCents: number
    where: keyof typeof TITLES_IN
  },
  today: string,
) {
  const { valueCents, costCents, gainCents } = line
  const paid: PanelFact[] =
    line.unitCostEur === null || costCents === null
      ? []
      : [
          { label: 'Payé par titre', value: formatPrice(line.unitCostEur) },
          { label: 'Payé en tout', value: formatCents(costCents) },
        ]
  return {
    name: shortName(line.name),
    /** « AIR · Action · 49,1 % du PEA » */
    code: [
      titleCode(line),
      shareText(valueCents, account.totalCents, account.where),
    ]
      .filter(Boolean)
      .join(' · '),
    worthCents: valueCents,
    gain:
      gainCents === null || costCents === null
        ? null
        : gainOf(gainCents, costCents),
    facts: [
      { label: 'Quantité', value: formatQuantity(line.quantity) },
      ...paid,
    ] satisfies PanelFact[],
    /** Its latest price and that price's day; null while it has none. */
    price:
      line.priceEur === null
        ? null
        : {
            value: formatPrice(line.priceEur),
            day:
              line.priceDay === null
                ? undefined
                : line.priceDay === today
                  ? 'Aujourd’hui'
                  : `Au ${formatShortDay(line.priceDay, today.slice(0, 4))}`,
          },
  }
}

/** The field of its price, and what it asks for while there is none. */
export const TITLE_PRICE = {
  label: 'Prix d’un titre',
  none: 'Taper son prix',
} as const
