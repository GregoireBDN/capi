import {
  SWITCH_LINE,
  SWITCH_ROOM,
  SWITCH_STILL,
  switchSceneAt,
} from '@capi/shared/switch-scene'
import type { SwitchScene as Scene } from '@capi/shared/switch-scene'
import { ChevronRight, SmartphoneNfc } from 'lucide-react-native'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { pale, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

const FINGER = 38
const LINE = {
  height: SWITCH_LINE,
  paddingHorizontal: 16,
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
} as const

/** The scene as time goes by; still, open and on, with reduced motion. */
function useScene() {
  const still = useReducedMotion()
  const scene = useSharedValue<Scene>(still ? SWITCH_STILL : switchSceneAt(0))
  const { setActive } = useFrameCallback(({ timeSinceFirstFrame }) => {
    scene.value = switchSceneAt(timeSinceFirstFrame)
  }, false)
  useEffect(() => {
    setActive(!still)
    return () => setActive(false)
  }, [still, setActive])
  return scene
}

/**
 * How to turn the payments on, played again and again (#1821): drawn from
 * `@capi/shared/switch-scene` as on the web. Hidden from VoiceOver: the
 * card says it in words.
 */
export function SwitchScene() {
  const theme = useTheme()
  const scene = useScene()
  const block = useAnimatedStyle(() => ({
    height: SWITCH_LINE * (1 + scene.value.open),
  }))
  const arrow = useAnimatedStyle(() => ({
    transform: [{ rotate: `${90 * scene.value.open}deg` }],
  }))
  const settings = useAnimatedStyle(() => ({ opacity: scene.value.open }))
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={SWITCH_ROOM}
    >
      <Animated.View
        style={[
          {
            overflow: 'hidden',
            borderRadius: 22,
            backgroundColor: pale(theme.primary, theme.card, theme),
          },
          block,
        ]}
      >
        <View style={LINE}>
          <View style={[styles.tile, { backgroundColor: theme.primary }]}>
            <SmartphoneNfc size={20} color={theme.onPrimary} />
          </View>
          <Name>Paiement</Name>
          <Animated.View
            style={[styles.arrow, { backgroundColor: theme.card }, arrow]}
          >
            <ChevronRight size={20} strokeWidth={2.8} color={theme.primary} />
          </Animated.View>
        </View>
        <Animated.View style={[LINE, settings]}>
          <Name>Automatisation</Name>
          <Toggle scene={scene} />
        </Animated.View>
      </Animated.View>
      <Finger scene={scene} />
    </View>
  )
}

const Name = ({ children }: { children: string }) => (
  <T size={17} weight={600} maxFontSizeMultiplier={1} style={{ flex: 1 }}>
    {children}
  </T>
)

function Toggle({ scene }: { scene: SharedValue<Scene> }) {
  const theme = useTheme()
  const on = useAnimatedStyle(() => ({ opacity: scene.value.on }))
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: 20 * scene.value.on }],
  }))
  return (
    <View style={styles.toggle}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.muted, opacity: 0.35 },
        ]}
      />
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.chart3 }, on]}
      />
      <Animated.View style={[styles.knob, knob]} />
    </View>
  )
}

function Finger({ scene }: { scene: SharedValue<Scene> }) {
  const theme = useTheme()
  const style = useAnimatedStyle(() => ({
    opacity: scene.value.finger * 0.45,
    transform: [
      { translateX: scene.value.x - FINGER / 2 },
      { translateY: scene.value.y - FINGER / 2 },
      { scale: 1 - 0.22 * scene.value.press },
    ],
  }))
  return (
    <Animated.View
      style={[
        styles.finger,
        { backgroundColor: theme.muted, borderColor: theme.card },
        style,
      ]}
    />
  )
}

const styles = StyleSheet.create({
  tile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggle: { width: 52, height: 32, borderRadius: 16, overflow: 'hidden' },
  knob: {
    position: 'absolute',
    top: 3,
    left: 3,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
  },
  finger: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: FINGER,
    height: FINGER,
    borderRadius: FINGER / 2,
    borderWidth: 3,
  },
})
