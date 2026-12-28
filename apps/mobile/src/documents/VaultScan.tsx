import {
  VAULT_SCAN_BOX,
  VAULT_SCAN_BREATH,
  VAULT_SCAN_BREATH_MS,
  VAULT_SCAN_CORNERS,
  VAULT_SCAN_FACE,
  VAULT_SCAN_GRIP,
  VAULT_SCAN_GRIP_MS,
  VAULT_SCAN_RING_RADIUS,
  VAULT_SCAN_TICK,
} from '@capi/shared/vault-scan'
import type { VaultPhase } from '@capi/shared/vault-scan'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import { useTheme } from '#/lib/theme'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const AnimatedPath = Animated.createAnimatedComponent(Path)

const VIEW_BOX = `0 0 ${VAULT_SCAN_BOX} ${VAULT_SCAN_BOX}`
const MIDDLE = VAULT_SCAN_BOX / 2
const RING_LENGTH = 2 * Math.PI * VAULT_SCAN_RING_RADIUS
/** Longer than the tick, so its dash hides it whole. */
const TICK_LENGTH = 84
const IN_OUT = Easing.bezier(0.77, 0, 0.175, 1)
const OUT = Easing.bezier(0.23, 1, 0.32, 1)

/**
 * The closed vault: a face scan, alone on the page, the web's drawing
 * (`@capi/shared/vault-scan`, #1544). At rest the frame breathes, which says
 * it can be touched; while the vault checks it closes on the face; once it
 * said yes the corners give way to a green ring that draws itself around a
 * tick. With « Réduire les animations » nothing breathes.
 */
export function VaultScan({ phase }: { phase: VaultPhase }) {
  const theme = useTheme()
  const still = useReducedMotion()
  const frame = useSharedValue(1)
  const yes = useSharedValue(0)
  const ring = useSharedValue(0)
  const tick = useSharedValue(0)

  useEffect(() => {
    cancelAnimation(frame)
    if (phase === 'ok') {
      frame.value = withTiming(VAULT_SCAN_GRIP, { duration: 180, easing: OUT })
    } else if (still) {
      frame.value = phase === 'checking' ? VAULT_SCAN_BREATH : 1
    } else if (phase === 'checking') {
      frame.value = withSequence(
        withTiming(VAULT_SCAN_BREATH, { duration: 120, easing: OUT }),
        withRepeat(
          withTiming(VAULT_SCAN_GRIP, {
            duration: VAULT_SCAN_GRIP_MS,
            easing: IN_OUT,
          }),
          -1,
          true,
        ),
      )
    } else {
      frame.value = withSequence(
        withTiming(1, { duration: 180, easing: OUT }),
        withRepeat(
          withTiming(VAULT_SCAN_BREATH, {
            duration: VAULT_SCAN_BREATH_MS,
            easing: IN_OUT,
          }),
          -1,
          true,
        ),
      )
    }
    const said = phase === 'ok' ? 1 : 0
    yes.value = withTiming(said, { duration: 260, easing: OUT })
    ring.value = withTiming(said, { duration: said ? 380 : 0, easing: OUT })
    tick.value = withDelay(
      said ? 90 : 0,
      withTiming(said, { duration: said ? 300 : 0, easing: OUT }),
    )
    return () => cancelAnimation(frame)
  }, [phase, still, frame, yes, ring, tick])

  const corners = useAnimatedStyle(() => ({
    opacity: 1 - yes.value,
    transform: [{ scale: frame.value }],
  }))
  const face = useAnimatedStyle(() => ({
    opacity: 1 - yes.value,
    transform: [{ scale: 1 - 0.15 * yes.value }],
  }))
  const said = useAnimatedStyle(() => ({ opacity: ring.value > 0 ? 1 : 0 }))
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_LENGTH * (1 - ring.value),
  }))
  const tickProps = useAnimatedProps(() => ({
    strokeDashoffset: TICK_LENGTH * (1 - tick.value),
  }))

  return (
    <View
      testID="vault-scan"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ width: '100%', aspectRatio: 1 }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, corners]}>
        <Svg width="100%" height="100%" viewBox={VIEW_BOX} fill="none">
          {VAULT_SCAN_CORNERS.map((d) => (
            <Path
              key={d}
              d={d}
              stroke={theme.primary}
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, face]}>
        <Svg width="100%" height="100%" viewBox={VIEW_BOX} fill="none">
          {VAULT_SCAN_FACE.map((d) => (
            <Path
              key={d}
              d={d}
              stroke={theme.primary}
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </Animated.View>
      {/* The yes: a ring drawn from the top, then its tick. */}
      <Animated.View style={[StyleSheet.absoluteFill, said]}>
        <Svg width="100%" height="100%" viewBox={VIEW_BOX} fill="none">
          <AnimatedCircle
            cx={MIDDLE}
            cy={MIDDLE}
            r={VAULT_SCAN_RING_RADIUS}
            stroke={theme.income}
            strokeWidth={9}
            strokeDasharray={RING_LENGTH}
            animatedProps={ringProps}
            rotation={-90}
            origin={`${MIDDLE}, ${MIDDLE}`}
          />
          <AnimatedPath
            d={VAULT_SCAN_TICK}
            stroke={theme.income}
            strokeWidth={10}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={TICK_LENGTH}
            animatedProps={tickProps}
          />
        </Svg>
      </Animated.View>
    </View>
  )
}
