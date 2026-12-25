import { formatDay } from '@capi/shared/calendar'
import { knownBalanceNote } from '@capi/shared/forecast'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/recurring'
import { View } from 'react-native'
import type { ForecastDto, ForecastPointDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'

/** One end of the curve: its day, and the balance that day. */
function End({
  point,
  right = false,
}: {
  point: ForecastPointDto
  right?: boolean
}) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: right ? 'flex-end' : 'flex-start' }}>
      <T size={16} weight={600} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
        {formatWholeEuros(point.balanceCents)}
      </T>
      <T size={14.5} color={theme.muted} maxFontSizeMultiplier={TIGHT_TEXT}>
        {formatShortDay(point.date)}
      </T>
    </View>
  )
}

/**
 * « Jour par jour »: the projected balance as a curve alone in a card. A
 * finger along it marks a day, which the blue card above then shows. The
 * balance is written at each end (owner, 2026-12-18: the curve « sans aucun
 * chiffre, c'est un peu bizarre »).
 */
export function Days({
  forecast,
  active,
  onActive,
}: {
  forecast: ForecastDto
  active: number | null
  onActive: (index: number | null) => void
}) {
  const theme = useTheme()
  const { points } = forecast
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle>Jour par jour</SectionTitle>
      <Card style={{ paddingVertical: 18, paddingHorizontal: 16, gap: 10 }}>
        <TouchCurve
          label={`Solde prévu par jour, ${knownBalanceNote(forecast)}`}
          points={points.map((point) => ({
            cents: point.balanceCents,
            label: formatDay(point.date),
          }))}
          active={active}
          onActive={onActive}
          color={theme.savings}
        />
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: 'row', justifyContent: 'space-between' }}
        >
          <End point={points[0]} />
          <End point={points[points.length - 1]} right />
        </View>
      </Card>
    </View>
  )
}
