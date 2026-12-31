import {
  SKY_BODY,
  SKY_COLORS,
  SKY_CRATERS,
  skyPlace,
} from '@capi/shared/theme-sky'
import { StyleSheet, View } from 'react-native'
import type { ViewStyle } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'

const GLOW = 44
const SIZE = 2 * SKY_BODY

/** The path in small straight steps, a little past its ends. */
const STEPS = Array.from({ length: 53 }, (_, i) => (i - 6) / 40)

const disc = (radius: number, x = 0, y = 0): ViewStyle => ({
  position: 'absolute',
  left: x - radius,
  top: y - radius,
  width: 2 * radius,
  height: 2 * radius,
  borderRadius: radius,
})

/** The sun, and the moon that comes over it from its right side. */
export function SkyBody({
  at,
  width,
}: {
  at: SharedValue<number>
  width: number
}) {
  const xs = STEPS.map((step) => skyPlace(step, width).x)
  const ys = STEPS.map((step) => skyPlace(step, width).y)
  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(at.value, STEPS, xs) },
      { translateY: interpolate(at.value, STEPS, ys) },
    ],
  }))
  const glow = useAnimatedStyle(() => {
    const night = interpolate(at.value, [0, 1], [0, 1], Extrapolation.CLAMP)
    return {
      opacity: 0.4 - 0.22 * night,
      transform: [{ scale: 1 - 0.18 * night }],
    }
  })
  // A window that slides over the sun; the moon in it does not move.
  const left = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          at.value,
          [0, 1],
          [SIZE, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }))
  const still = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          at.value,
          [0, 1],
          [-SIZE, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }))
  return (
    <Animated.View style={[styles.origin, place]}>
      <Animated.View
        style={[disc(GLOW), { backgroundColor: SKY_COLORS.glow }, glow]}
      />
      <View
        style={[
          disc(SKY_BODY),
          { overflow: 'hidden', backgroundColor: SKY_COLORS.sun },
        ]}
      >
        <Animated.View style={[styles.window, left]}>
          <Animated.View style={[styles.window, still]}>
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: SKY_COLORS.moon },
              ]}
            />
            {SKY_CRATERS.map(([x, y, r]) => (
              <View
                key={r}
                style={[
                  disc(r, SKY_BODY + x, SKY_BODY + y),
                  { backgroundColor: SKY_COLORS.crater },
                ]}
              />
            ))}
          </Animated.View>
        </Animated.View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  origin: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  window: { width: SIZE, height: SIZE, overflow: 'hidden' },
})
