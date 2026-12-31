import { useId } from 'react'
import { StyleSheet, View } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { useTheme } from '#/lib/theme'

/** Over the dock, where the list goes; then the panel's own colour. */
const RISE = 36
const FADE = 60

/**
 * First in a `KeyboardDock` with two keys or more: the list fades into the
 * panel behind them, so no scrap of it shows around them (#1834).
 */
export function DockFade() {
  const theme = useTheme()
  // A browser looks a gradient up by its id in the whole page.
  const id = useId()
  return (
    <View
      pointerEvents="none"
      // The dock's own margins (18), and past the foot of the panel.
      style={[
        StyleSheet.absoluteFill,
        { left: -18, right: -18, top: -RISE, bottom: -80 },
      ]}
    >
      <Svg width="100%" height={FADE}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.panel} stopOpacity={0} />
            <Stop offset="1" stopColor={theme.panel} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <View style={{ flex: 1, backgroundColor: theme.panel }} />
    </View>
  )
}
