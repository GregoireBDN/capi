import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated'

/** A part of a screen, coming up after the ones before it. */
export function Rise({
  at,
  grow = false,
  children,
}: {
  /** Its place among the screen's parts, from 0. */
  at: number
  /** Takes the room left. */
  grow?: boolean
  children: ReactNode
}) {
  const still = useReducedMotion()
  return (
    <Animated.View
      entering={
        still
          ? undefined
          : FadeInDown.delay(120 + at * 70)
              .duration(520)
              .easing(Easing.bezier(0.2, 0.8, 0.2, 1))
      }
      style={grow ? { flex: 1 } : undefined}
    >
      {children}
    </Animated.View>
  )
}

/**
 * The keys at the foot of a screen. The room left is shared between the
 * top of the screen and the gap over these keys (the owner, 2026-12-28:
 * « tout est stack vers le haut », centre it more), so a short screen sits
 * near the middle and a full one is as before.
 */
export function Foot({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexGrow: 1, justifyContent: 'flex-end', gap: 8 }}>
      {children}
    </View>
  )
}

/**
 * Two keys side by side at the foot of a screen (the owner, 2026-12-30):
 * the way back on the left, the way on beside it, the same on every
 * screen that has both. In a panel, whose way back is at its top, `on` is
 * alone across it.
 */
export function KeyPair({ back, on }: { back?: ReactNode; on: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {back && <View style={{ flex: 1 }}>{back}</View>}
      <View style={{ flex: 1 }}>{on}</View>
    </View>
  )
}
