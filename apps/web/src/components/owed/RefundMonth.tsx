import { AnswerFigure, cn } from '@capi/ui'
import { ArrowRightIcon, UserIcon } from 'lucide-react'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE } from './DebtArrows'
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
 * The refund's head (#1213, the owner's « Le fil », 2026-12-19: no bar,
 * no sentence about the day): who pays whom, their avatars joined by an
 * arrow, and the total as the big figure, on the page (never in a card,
 * direction E). The periods follow in `TransferLines`.
 */
export function RefundFigure({
  name,
  netCents,
}: {
  name: string
  netCents: number
}) {
  const arrow = (
    <ArrowRightIcon
      aria-hidden
      className={cn('size-4 shrink-0', netCents < 0 ? OWE_TONE : OWED_TONE)}
    />
  )
  return (
    <AnswerFigure
      label={
        <span className="flex items-center gap-2">
          {netCents !== 0 && (
            <span aria-hidden className="flex items-center gap-1.5">
              {netCents > 0 ? (
                <>
                  <ContactAvatar name={name} size="sm" />
                  {arrow}
                  <MeDisc />
                </>
              ) : (
                <>
                  <MeDisc />
                  {arrow}
                  <ContactAvatar name={name} size="sm" />
                </>
              )}
            </span>
          )}
          <span>
            {netCents === 0
              ? 'Rien à rembourser'
              : netCents > 0
                ? `${name} vous doit`
                : `Vous devez à ${name}`}
          </span>
        </span>
      }
      value={formatCents(Math.abs(netCents))}
      tone={netCents > 0 ? 'good' : 'neutral'}
    />
  )
}

/** « Vous »: the owner's disc beside the person's. */
function MeDisc() {
  return (
    <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-full [&_svg]:size-3.5">
      <UserIcon />
    </span>
  )
}
