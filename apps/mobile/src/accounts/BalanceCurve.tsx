import type { CurvePoint } from '@capi/shared/account-page'
import { View } from 'react-native'
import { Card } from '#/ui/Card'
import { TouchCurve } from '#/ui/TouchCurve'

/**
 * The balance's month ends as a curve a finger reads. A missing statement is
 * said by the day beside the figure, and in words to VoiceOver: what adds it
 * is the title's round key (the owner, 2027-01-01, #1541).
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
  if (points.length === 0) return null
  return (
    <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
      {missing !== null && (
        <View
          accessible
          accessibilityLabel={`Relevé manquant, ${missing}`}
          style={{ position: 'absolute', width: 1, height: 1 }}
        />
      )}
      <TouchCurve
        label="Solde en fin de mois"
        points={points}
        active={active}
        onActive={onActive}
      />
    </Card>
  )
}
