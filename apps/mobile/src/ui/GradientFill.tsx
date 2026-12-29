import { useId } from 'react'
import { StyleSheet } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'

/**
 * A gradient behind what a card holds, from its first colour to its second:
 * across the card, or down it (`down`), flat until `start` (0 to 1). The card
 * cuts it to its corners (`overflow: 'hidden'`).
 */
export function GradientFill({
  from,
  to,
  down = false,
  start = 0,
}: {
  from: string
  to: string
  down?: boolean
  start?: number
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
        <LinearGradient id={id} x1="0" y1="0" x2={down ? '0' : '1'} y2="1">
          <Stop offset={start} stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}
