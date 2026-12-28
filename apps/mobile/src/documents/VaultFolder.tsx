import {
  VAULT_FLAP,
  VAULT_FOLDER_HEIGHT,
  VAULT_FOLDER_WIDTH,
  VAULT_IDLE_MS,
  VAULT_LEAVE_MS,
  VAULT_OK_MS,
  VAULT_SHEETS,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { LockKeyhole } from 'lucide-react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { mix, useTheme } from '#/lib/theme'

/** Where the drawing is: at rest, at the top of its rocking, ajar, open. */
const REST = 0
const PEEK = 1
const AJAR = 2
const OPEN = 3
const STOPS = [REST, PEEK, AJAR, OPEN]
const OUT = Easing.bezier(0.22, 1, 0.36, 1)
const POP = Easing.bezier(0.34, 1.56, 0.64, 1)
const IN_OUT = Easing.inOut(Easing.ease)
const LINES = [18, 36, 54]
const LEAVE_DELAY_MS = 120

type SheetPlaces = (typeof VAULT_SHEETS)[number]

function Sheet({ at, sheet }: { at: SharedValue<number>; sheet: SheetPlaces }) {
  const theme = useTheme()
  const { rest, peek, out } = sheet
  const moved = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(at.value, STOPS, [
          rest[1],
          peek[1],
          peek[1],
          out[1],
        ]),
      },
      {
        rotate: `${interpolate(at.value, STOPS, [rest[0], peek[0], peek[0], out[0]])}deg`,
      },
    ],
  }))
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 24,
          right: 24,
          top: 36,
          height: 130,
          borderRadius: 12,
          backgroundColor: '#ffffff',
          transformOrigin: 'bottom',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.2)',
        },
        moved,
      ]}
    >
      {LINES.map((top) => (
        <View
          key={top}
          style={{
            position: 'absolute',
            left: 16,
            right: 40,
            top,
            height: 8,
            borderRadius: 4,
            backgroundColor: mix(theme.primary, '#ffffff', 0.2),
          }}
        />
      ))}
    </Animated.View>
  )
}

/**
 * The closed vault: a blue folder whose sheets stick out, alone on the page,
 * the web's drawing (`@capi/shared/vault-folder`; the owner's « Dossier »,
 * 2026-12-28). At rest the sheets and the flap rock, which says it can be
 * touched; while the vault asks who is there the folder stays ajar; once it
 * said yes the flap falls open and the sheets rise; `leaving`, drawn over
 * the open vault, sinks and fades while the folders fly out of it. With
 * « Réduire les animations » nothing rocks.
 */
export function VaultFolder({ phase }: { phase: VaultPhase }) {
  const theme = useTheme()
  const still = useReducedMotion()
  const opened = phase === 'ok' || phase === 'leaving'
  const at = useSharedValue(phase === 'leaving' ? OPEN : REST)
  const gone = useSharedValue(0)
  const back = mix(theme.primary, '#000000', 0.8)

  useEffect(() => {
    cancelAnimation(at)
    if (opened)
      at.value = withTiming(OPEN, { duration: VAULT_OK_MS, easing: POP })
    else if (phase === 'checking')
      at.value = withTiming(AJAR, { duration: VAULT_OK_MS, easing: OUT })
    else if (still) at.value = REST
    else {
      at.value = REST
      at.value = withRepeat(
        withTiming(PEEK, { duration: VAULT_IDLE_MS, easing: IN_OUT }),
        -1,
        true,
      )
    }
    if (phase === 'leaving')
      gone.value = withDelay(
        LEAVE_DELAY_MS,
        withTiming(1, { duration: VAULT_LEAVE_MS, easing: OUT }),
      )
    return () => cancelAnimation(at)
  }, [phase, opened, still, at, gone])

  const whole = useAnimatedStyle(() => ({
    opacity: 1 - gone.value,
    transform: [
      { translateY: 60 * gone.value },
      { scale: 1 - 0.3 * gone.value },
    ],
  }))
  const flap = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      {
        rotateX: `${interpolate(at.value, STOPS, [0, VAULT_FLAP.rest, VAULT_FLAP.checking, VAULT_FLAP.open])}deg`,
      },
    ],
  }))

  return (
    <Animated.View
      testID="vault-folder"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        { width: VAULT_FOLDER_WIDTH, height: VAULT_FOLDER_HEIGHT },
        whole,
      ]}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 96,
          height: 44,
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          backgroundColor: back,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 22,
          bottom: 0,
          borderRadius: 22,
          backgroundColor: back,
        }}
      />
      {VAULT_SHEETS.map((sheet, index) => (
        <Sheet key={index} at={at} sheet={sheet} />
      ))}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 128,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
            transformOrigin: 'bottom',
          },
          flap,
        ]}
      >
        <LockKeyhole size={44} color="#ffffff" />
      </Animated.View>
    </Animated.View>
  )
}
