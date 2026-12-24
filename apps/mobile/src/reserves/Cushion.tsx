import { ChevronRight, Shield } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { cushionMonths, cushionSpan } from '@capi/shared/reserves'
import type { ReservesDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * « Matelas » (#996): how many months of expenses the cushion covers, one
 * segment a month up to what it aims at, « 1,4 · mois sur 3 »; it opens its
 * envelope. Without a cushion yet, the row that chooses one.
 */
export function Cushion({
  plan,
  onChoose,
  onOpen,
}: {
  plan: ReservesDto
  onChoose: () => void
  onOpen: (envelopeId: string) => void
}) {
  const theme = useTheme()
  const cushion = plan.reserves.find(
    (reserve) => reserve.envelopeId === plan.cushionEnvelopeId,
  )
  if (!cushion)
    return (
      <Card style={{ borderRadius: 30 }}>
        <Press
          sink={0.98}
          accessibilityLabel="Matelas, choisir"
          onPress={onChoose}
          style={{ minHeight: 68, padding: 14, ...ROW }}
        >
          <Disc icon={Shield} color={theme.chart3} />
          <T weight={600} style={{ flex: 1 }}>
            Matelas
          </T>
          <T size={17} weight={600} color={theme.primary}>
            Choisir
          </T>
          <ChevronRight size={20} color={theme.muted} />
        </Press>
      </Card>
    )
  const color = cushion.color ?? theme.primary
  const span = cushionSpan(
    cushion.totalCents,
    cushion.targetCents,
    plan.averageExpenseCents,
  )
  const months = cushionMonths(cushion.totalCents, plan.averageExpenseCents)
  const held = formatWholeEuros(cushion.totalCents)
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={
          span && months !== null
            ? `${cushion.name}, ${months} mois de dépenses sur ${span.aimed}, voir`
            : `${cushion.name}, ${held}, voir`
        }
        onPress={() => onOpen(cushion.envelopeId)}
        style={{ minHeight: 68, padding: 14, ...ROW }}
      >
        <Disc icon={categoryIcon(cushion.icon ?? 'shield')} color={color} />
        <View style={{ flex: 1, gap: 7 }}>
          <T weight={600} numberOfLines={1}>
            {cushion.name}
          </T>
          {span ? (
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {Array.from({ length: span.aimed }, (_, month) => (
                <View key={month} style={{ flex: 1 }}>
                  <Meter
                    value={Math.min(Math.max(span.covered - month, 0), 1)}
                    max={1}
                    color={color}
                  />
                </View>
              ))}
            </View>
          ) : (
            <T size={16.5} color={theme.muted} tabular>
              {held}
            </T>
          )}
        </View>
        {span && months !== null && (
          <View style={{ alignItems: 'flex-end' }}>
            <T
              size={22}
              weight={700}
              tabular
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {months}
            </T>
            <T
              size={14.5}
              color={theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              mois sur {span.aimed}
            </T>
          </View>
        )}
      </Press>
    </Card>
  )
}

const ROW = { gap: 13, flexDirection: 'row', alignItems: 'center' } as const
