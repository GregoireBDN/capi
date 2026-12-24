import { Card } from '@capi/ui'
import { TouchCurve } from '#/components/shared'
import type { CurvePoint } from '#/components/shared'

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
