import { Card } from '@capi/ui'
import type { BalanceHistoryDto } from '#/api/types.gen'
import { TouchCurve } from '#/components/shared'
import type { CurvePoint } from '#/components/shared'
import { formatShortMonth } from '@capi/shared/calendar'
import { formatShortDay } from '@capi/shared/period'

/**
 * The balance at each month end of the history, then its last known day
 * (the owner, 2026-12-18: « reprendre la même chose qu'au tableau de
 * bord »). Empty under three points: no curve to draw.
 */
export function monthEndPoints(
  history: BalanceHistoryDto | undefined,
  year: string,
): CurvePoint[] {
  const days = history?.points ?? []
  const ends = new Map<string, { date: string; cents: number }>()
  for (const point of days) {
    ends.set(point.date.slice(0, 7), {
      date: point.date,
      cents: point.balanceCents,
    })
  }
  const all = [...ends.entries()]
  const points = all.map(([month, end], i) => ({
    cents: end.cents,
    label:
      i === all.length - 1
        ? `Au ${formatShortDay(end.date, year)}`
        : `Fin ${formatShortMonth(month)}`,
  }))
  return points.length > 2 ? points : []
}

/**
 * The balance's month ends as the dashboard's curve, in a card under the
 * big figure: touched, the figure shows that month end.
 */
export function BalanceCurve({
  points,
  active,
  onActive,
}: {
  points: CurvePoint[]
  active: number | null
  onActive: (index: number | null) => void
}) {
  if (points.length === 0) return null
  return (
    <Card className="min-w-0 px-3 pt-3 pb-3">
      <TouchCurve
        label="Solde en fin de mois"
        testId="balance"
        points={points}
        active={active}
        onActive={onActive}
      />
    </Card>
  )
}
