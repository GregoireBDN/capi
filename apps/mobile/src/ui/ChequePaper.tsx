import { useId } from 'react'
import { StyleSheet } from 'react-native'
import {
  Defs,
  LinearGradient,
  Path,
  Pattern,
  Rect,
  Stop,
  Svg,
} from 'react-native-svg'
import { mix } from '#/lib/theme'

/**
 * A cheque's paper under its content (Salaire's cheque, an account's card):
 * lighter at the top left, deeper at the bottom right, its faint waves the
 * web's (`CHEQUE_WAVES`, #1557). The parent clips it
 * (`overflow: 'hidden'`) and gives the corners.
 */
export function ChequePaper({
  color,
  light = mix(color, '#ffffff', 0.8),
  deep = mix(color, '#000000', 0.7),
}: {
  /** The paper's colour, reached a little past the middle. */
  color: string
  /** The top left corner. */
  light?: string
  /** The bottom right corner. */
  deep?: string
}) {
  // A browser looks a gradient up by its id in the whole page.
  const id = useId()
  const waves = `${id}-waves`
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} />
          <Stop offset="0.55" stopColor={color} />
          <Stop offset="1" stopColor={deep} />
        </LinearGradient>
        <Pattern
          id={waves}
          width="120"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <Path
            d="M0 8 Q15 2 30 8 T60 8 T90 8 T120 8"
            fill="none"
            stroke="#ffffff"
            strokeOpacity={0.09}
            strokeWidth={1.2}
          />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
      <Rect width="100%" height="100%" fill={`url(#${waves})`} />
    </Svg>
  )
}
