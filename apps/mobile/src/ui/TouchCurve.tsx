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
/** Room kept at both ends for the dot, which ends inside the curve's box. */
export const CURVE_PAD = 8
const PAD = CURVE_PAD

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
  under,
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
  /**
   * A second amount at each point, a plain line on the same scale (an
   * account's invested amount under its value); null where unknown.
   */
  under?: { cents: (number | null)[]; color: string }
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
  const box = { width, height: HEIGHT, pad: PAD }
  const values = points.map(({ cents }) => cents)
  const known = (under?.cents ?? []).flatMap((cents, index) =>
    cents === null || index >= count ? [] : [{ cents, index }],
  )
  const among = [...values, ...known.map(({ cents }) => cents)]
  const drawn = curvePoints(values, box, among)
  const line = linePath(drawn)
  // Its own heights, at the same places along the curve.
  const underLine = linePath(
    curvePoints(among, box, among)
      .slice(count)
      .map(({ y }, i) => ({ x: drawn[known[i].index].x, y })),
  )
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
            {under && known.length > 1 && (
              <Path
                d={underLine}
                fill="none"
                stroke={under.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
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
