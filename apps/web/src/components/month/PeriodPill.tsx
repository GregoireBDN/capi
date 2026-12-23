import { FigurePill } from '@capi/ui'
import type { MonthPeriodDto } from '#/api/types.gen'
import { currentMonth } from '@capi/shared/calendar'
import { periodPill } from '@capi/shared/period'

/**
 * How far the month's figures go, under the page's big figure (#1089):
 * « au 13 déc. · mois en cours », its dot filling with the days known.
 * Nothing for a complete month. A month page hides it from `md` up, where
 * the month bar says it (#505): `className="md:hidden"`.
 */
export function PeriodPill({
  period,
  className,
}: {
  period: MonthPeriodDto | undefined
  className?: string
}) {
  const pill = period ? periodPill(period, currentMonth()) : null
  if (!pill) return null
  return (
    <FigurePill fill={pill.fill} sentence={pill.sentence} className={className}>
      {pill.text}
    </FigurePill>
  )
}

/**
 * The same note as a few grey words beside the big figure's label (Budget,
 * the owner's « A · Dans le libellé », 2026-12-15: the pill took too much
 * room): « · aucune donnée », « · au 13 déc. ». The month is in the title,
 * so « mois en cours » is left out. Nothing for a complete month.
 */
export function PeriodLabelNote({
  period,
}: {
  period: MonthPeriodDto | undefined
}) {
  const pill = period ? periodPill(period, currentMonth()) : null
  if (!pill) return null
  return (
    <span
      data-slot="period-label-note"
      title={pill.sentence}
      className="text-[0.65rem] whitespace-nowrap"
    >
      <span aria-hidden> · </span>
      <span aria-hidden>{pill.text.split(' · ')[0]}</span>
      <span className="sr-only">, {pill.sentence}</span>
    </span>
  )
}
