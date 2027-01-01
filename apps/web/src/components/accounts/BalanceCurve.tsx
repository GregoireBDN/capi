import { Card } from '@capi/ui'
import { TouchCurve } from '#/components/shared'
import type { CurvePoint } from '#/components/shared'

/**
 * The balance's month ends as the dashboard's curve, in a card under the
 * big figure: touched, the figure shows that month end. A missing statement
 * is said by the day beside the figure, and in words to a screen reader:
 * what adds it is the title's round key (the owner, 2027-01-01, #1541).
 */
export function BalanceCurve({
  points,
  active,
  onActive,
  missing,
}: {
  points: CurvePoint[]
  active: number | null
  onActive: (index: number | null) => void
  /** « les opérations s’arrêtent au 12 oct. », else null. */
  missing: string | null
}) {
  return (
    <>
      {missing !== null && (
        <p role="status" className="sr-only">
          Relevé manquant, {missing}
        </p>
      )}
      {points.length > 0 && (
        <Card className="min-w-0 overflow-hidden p-3">
          <TouchCurve
            label="Solde en fin de mois"
            testId="balance"
            points={points}
            active={active}
            onActive={onActive}
          />
        </Card>
      )}
    </>
  )
}
