import { FigurePill } from '@capi/ui'
import type { MonthPeriodDto } from '#/api/types.gen'
import { currentMonth } from '#/lib/calendar'
import { periodPill } from '#/lib/period'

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
