import { useId } from 'react'
import { StyleSheet } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { mix } from '#/lib/theme'

/**
 * A cheque's paper under its content (Salaire's cheque, an account's card):
 * lighter at the top left, deeper at the bottom right. The parent clips it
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
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}
