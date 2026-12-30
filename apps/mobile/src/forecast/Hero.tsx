import { figureLabel } from '@capi/shared/forecast'
import { formatWholeEuros } from '@capi/shared/money'
import { router } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { View } from 'react-native'
import type { ForecastDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/**
 * The top of « Prévision »: the month-end balance as the page's big figure
 * (or the day touched on the curve below), today's balance under it, and
 * the settings behind a round white gear. On the page, no card (the owner,
 * 2026-12-30: the blue card and its gradient were « trop extravagante »).
 */
export function Hero({
  forecast,
  active,
}: {
  forecast: ForecastDto
  /** The day touched on the curve below; the month's end without one. */
  active: number | null
}) {
  const theme = useTheme()
  const { points } = forecast
  const last = points.length - 1
  const shown = Math.min(active ?? last, last)
  const point = points[shown]
  return (
    <BigFigure
      label={figureLabel(point.date, shown === last)}
      value={formatWholeEuros(point.balanceCents)}
      aside={
        <View style={{ boxShadow: theme.shadow, borderRadius: 22 }}>
          <RoundKey
            kind="card"
            icon={Settings}
            label="Réglages"
            onPress={() => {
              haptic.open()
              router.push('/reglages-prevision')
            }}
          />
        </View>
      }
    >
      <T
        size={16.5}
        color={theme.muted}
        tabular
        style={{ paddingHorizontal: 5, marginTop: -6 }}
      >
        Aujourd’hui{' '}
        <T size={16.5} weight={600} tabular>
          {formatWholeEuros(forecast.startingBalanceCents)}
        </T>
      </T>
    </BigFigure>
  )
}
