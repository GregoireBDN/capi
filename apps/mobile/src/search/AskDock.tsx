import type { ReactNode } from 'react'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '#/lib/theme'
import { useKeyboardLift } from '#/ui/use-keyboard-lift'

const FOOT = 16

/**
 * The foot of the panel: the pills and the field, over what scrolls (a
 * panel's scroll view takes its whole frame on an iPhone) and riding on the
 * keyboard.
 */
export function AskDock({
  onHeight,
  children,
}: {
  onHeight: (height: number) => void
  children: ReactNode
}) {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const lift = useKeyboardLift()
  const rest = Math.max(bottom, FOOT)
  const ride = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(lift.value + 10 - rest, 0) }],
  }))
  return (
    <Animated.View
      onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)}
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingTop: 6,
          paddingHorizontal: 16,
          paddingBottom: rest,
          gap: 12,
          backgroundColor: theme.panel,
        },
        ride,
      ]}
    >
      {children}
    </Animated.View>
  )
}
