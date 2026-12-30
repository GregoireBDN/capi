import { figureLabel } from '@capi/shared/forecast'
import { formatWholeEuros } from '@capi/shared/money'
import { router } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { useId, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Defs, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg'
import type { ForecastDto } from '#/api/types.gen'
import { curvePoints, linePath } from '#/lib/chart'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const WHITE = '#ffffff'
const SOFT = '#ffffffbf'
const CURVE = 64

/** The card's blue: the primary, deeper at the bottom right. */
function Fill({ color }: { color: string }) {
  // A browser looks a gradient up by its id in the whole page.
  const id = useId()
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={color} />
          <Stop offset="1" stopColor={mix(color, '#000000', 0.6)} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

/** The month's curve in white across the card's foot, a picture only. */
function WhiteCurve({ values }: { values: number[] }) {
  const [width, setWidth] = useState(0)
  const drawn = curvePoints(values, { width, height: CURVE, pad: 3 })
  const line = linePath(drawn)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: CURVE, marginTop: 12 }}
    >
      {width > 0 && values.length > 1 && (
        <Svg width={width} height={CURVE}>
          <Path
            d={`${line} L${drawn[drawn.length - 1].x},${CURVE} L${drawn[0].x},${CURVE} Z`}
            fill={WHITE}
            fillOpacity={0.15}
          />
          <Path
            d={line}
            fill="none"
            stroke={WHITE}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}
    </View>
  )
}

/**
 * The top of « Prévision » (the owner's « C · Carte bleue fin de mois »,
 * 2026-12-18): one blue card, the month-end balance in large (or the day
 * touched on the curve below), today's balance under it, the month's curve
 * in white, and the settings behind a gear where they act.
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
  const label = figureLabel(point.date, shown === last)
  return (
    <View
      style={{
        borderRadius: radii.card,
        overflow: 'hidden',
        padding: 20,
        boxShadow: theme.shadow,
      }}
    >
      <Fill color={theme.primary} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          accessible
          accessibilityLabel={`${label}, ${formatWholeEuros(point.balanceCents)}. Aujourd’hui ${formatWholeEuros(forecast.startingBalanceCents)}`}
          style={{ flex: 1 }}
        >
          <T size={16.5} weight={500} color={SOFT}>
            {label}
          </T>
          <T
            size={46}
            // The narrow face of every big figure, upright, as on the web.
            weight="figure"
            color={WHITE}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {formatWholeEuros(point.balanceCents)}
          </T>
          <T size={16.5} weight={500} color={SOFT} tabular>
            Aujourd’hui{' '}
            <T size={16.5} weight={700} color={WHITE} tabular>
              {formatWholeEuros(forecast.startingBalanceCents)}
            </T>
          </T>
        </View>
        <Press
          sink={0.9}
          accessibilityLabel="Réglages"
          onPress={() => {
            haptic.open()
            router.push('/reglages-prevision')
          }}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            marginTop: -6,
            marginRight: -6,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#ffffff26',
          }}
        >
          <Settings size={22} color={WHITE} />
        </Press>
      </View>
      <WhiteCurve values={points.map((p) => p.balanceCents)} />
    </View>
  )
}
