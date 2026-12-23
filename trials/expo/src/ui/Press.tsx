import { Pressable } from 'react-native'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
const SPRING = { mass: 0.4, stiffness: 420, damping: 22 }

/** Anything tapped: sinks under the finger, springs back when let go. */
export function Press({
  sink = 0.96,
  style,
  ...props
}: Omit<PressableProps, 'style'> & {
  sink?: number
  style?: StyleProp<ViewStyle>
}) {
  const scale = useSharedValue(1)
  const sunk = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={(event) => {
        scale.value = withSpring(sink, SPRING)
        props.onPressIn?.(event)
      }}
      onPressOut={(event) => {
        scale.value = withSpring(1, SPRING)
        props.onPressOut?.(event)
      }}
      style={[style, sunk]}
    />
  )
}
