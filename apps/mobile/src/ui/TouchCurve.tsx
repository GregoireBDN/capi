import { useCallback, useId, useState } from 'react'
import { View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Svg,
} from 'react-native-svg'
import { curvePoints, linePath, nearestPoint } from '#/lib/chart'
import { formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import { adjustable, useFinger } from './use-finger'

const HEIGHT = 120
const PAD = 8

export interface CurvePoint {
  cents: number
  /** « Fin oct. 2026 », « Aujourd’hui ». */
  label: string
}

/** Amounts through time as a line; a finger along it marks the nearest. */
export function TouchCurve({
  label,
  points,
  active,
  onActive,
  color,
  rim,
}: {
  /** What the curve is, for VoiceOver. */
  label: string
  /** At least one. */
  points: CurvePoint[]
  active: number | null
  onActive: (index: number | null) => void
  color?: string
  /** Around the dot: what the curve sits on, the card without one. */
  rim?: string
}) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  const area = useId()
  const [width, setWidth] = useState(0)
  const count = points.length
  const at = useCallback(
    (x: number) => nearestPoint(x, count, { width, pad: PAD }),
    [count, width],
  )
  const gesture = useFinger(at, onActive)
  const drawn = curvePoints(
    points.map(({ cents }) => cents),
    { width, height: HEIGHT, pad: PAD },
  )
  const line = linePath(drawn)
  const shown = Math.min(active ?? count - 1, count - 1)
  const dot = drawn[shown]
  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        {...adjustable(shown, count, onActive)}
        accessibilityLabel={label}
        accessibilityValue={{
          text: `${points[shown].label}, ${formatWholeEuros(points[shown].cents)}`,
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id={area} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={tone} stopOpacity={0.22} />
                <Stop offset="1" stopColor={tone} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path
              d={`${line} L${drawn[count - 1].x},${HEIGHT} L${drawn[0].x},${HEIGHT} Z`}
              fill={`url(#${area})`}
            />
            <Path
              d={line}
              fill="none"
              stroke={tone}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {active !== null && (
              <Line
                x1={dot.x}
                x2={dot.x}
                y1={0}
                y2={HEIGHT}
                stroke={tone}
                strokeOpacity={0.35}
                strokeWidth={2}
              />
            )}
            <Circle
              cx={dot.x}
              cy={dot.y}
              r={active === null ? 5 : 8}
              fill={tone}
              stroke={rim ?? theme.card}
              strokeWidth={3}
            />
          </Svg>
        )}
      </View>
    </GestureDetector>
  )
}
