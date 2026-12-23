import { View } from 'react-native'
import { Path, Svg } from 'react-native-svg'

const STEP = 5
/** Wider than any phone: the bar around it cuts what is too much. */
const WIDTH = 480

/** Slanted stripes over what holds it: what is still to come. */
export function Hatch({ color, height }: { color: string; height: number }) {
  const lines = Array.from(
    { length: Math.ceil((WIDTH + height) / STEP) },
    (_, i) => `M${i * STEP},0 l${-height},${height}`,
  ).join(' ')
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.7 }}
    >
      <Svg width={WIDTH} height={height}>
        <Path d={lines} stroke={color} strokeWidth={2} />
      </Svg>
    </View>
  )
}
