import { AnswerFigure } from '@capi/ui'
import { DebtArrow } from './DebtArrows'
import { formatCents } from '#/lib/money'
import type { TransferRecap } from './transfer-recap'

/** The refund in three parts, signed for the owner (+ they owe him). */
export interface RefundParts {
  before: number
  month: number
  coming: number
  /** The last ticked charge's day, `YYYY-MM-DD`. */
  dueOn: string | null
}

export function refundParts(recap: TransferRecap): RefundParts {
  return {
    before: recap.beforeCents,
    month: recap.netCents - recap.beforeCents - recap.tickedCents,
    coming: recap.tickedCents,
    dueOn:
      recap.ticked
        .map((line) => line.date)
        .sort()
        .at(-1) ?? null,
  }
}

/**
 * The refund's head (#1213, the owner, 2026-12-19: no words, « un schéma
 * clair », from what the app already has): the one-way arrow of the item
 * sheets (`DebtArrow`, #950), the owner, the line with its head towards
 * whoever gets the money and the total on it, them. Said once, not again
 * as a big figure.
 */
export function RefundFigure({
  name,
  netCents,
}: {
  name: string
  netCents: number
}) {
  if (netCents === 0) {
    return <AnswerFigure label="Rien à rembourser" value={formatCents(0)} />
  }
  return (
    <DebtArrow
      name={name}
      direction={netCents > 0 ? 'in' : 'out'}
      cents={Math.abs(netCents)}
    />
  )
}
