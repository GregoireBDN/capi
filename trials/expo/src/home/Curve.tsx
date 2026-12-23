import { useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Svg,
} from 'react-native-svg'
import { haptic } from '../lib/haptics'
import { useTheme } from '../lib/theme'

const HEIGHT = 120
const PAD = 8

/**
 * The month ends as a line. A finger along it marks the nearest one, with a
 * tick under the finger at each; up and down still scrolls the page.
 */
export function Curve({
  values,
  active,
  onActive,
}: {
  values: number[]
  active: number | null
  onActive: (index: number | null) => void
}) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const last = values.length - 1
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  const x = (i: number) => PAD + (i / last) * (width - 2 * PAD)
  const y = (value: number) =>
    HEIGHT - PAD - ((value - low) / span) * (HEIGHT - 2 * PAD)
  const line = values
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')
  const at = useRef<number | null>(null)

  const gesture = useMemo(() => {
    const move = (px: number) => {
      const share = (px - PAD) / (width - 2 * PAD || 1)
      const next = Math.min(last, Math.max(0, Math.round(share * last)))
      if (next === at.current) return
      at.current = next
      haptic.choice()
      onActive(next)
    }
    return Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-6, 6])
      .failOffsetY([-12, 12])
      .onStart((event) => move(event.x))
      .onUpdate((event) => move(event.x))
      .onFinalize(() => {
        at.current = null
        onActive(null)
      })
  }, [width, last, onActive])

  const shown = active ?? last
  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        accessible
        accessibilityLabel="Patrimoine en fin de mois"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={theme.primary} stopOpacity={0.22} />
                <Stop offset="1" stopColor={theme.primary} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path
              d={`${line} L${x(last)},${HEIGHT} L${x(0)},${HEIGHT} Z`}
              fill="url(#area)"
            />
            <Path
              d={line}
              fill="none"
              stroke={theme.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {active !== null && (
              <Line
                x1={x(shown)}
                x2={x(shown)}
                y1={0}
                y2={HEIGHT}
                stroke={theme.primary}
                strokeOpacity={0.35}
                strokeWidth={2}
              />
            )}
            <Circle
              cx={x(shown)}
              cy={y(values[shown])}
              r={active === null ? 5 : 8}
              fill={theme.primary}
              stroke={theme.card}
              strokeWidth={3}
            />
          </Svg>
        )}
      </View>
    </GestureDetector>
  )
}
