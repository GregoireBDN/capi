import {
  VAULT_FLAP,
  VAULT_FOLDER_HEIGHT,
  VAULT_FOLDER_WIDTH,
  VAULT_IDLE_MS,
  VAULT_LEAVE_DELAY_MS,
  VAULT_LEAVE_MS,
  VAULT_LEAVE_SCALE,
  VAULT_OK_MS,
  VAULT_SHEET,
  VAULT_SHEETS,
  VAULT_SHEETS_FADE_MS,
  VAULT_SHEET_LAG,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { Download, LockKeyhole, LockKeyholeOpen } from 'lucide-react-native'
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
import { KIND_LOOK } from './kinds'

/** Where the drawing is: at rest, at the top of its rocking, open. */
const REST = 0
const PEEK = 1
const OPEN = 2
const STOPS = [REST, PEEK, OPEN]
const OUT = Easing.bezier(0.22, 1, 0.36, 1)
const IN_OUT = Easing.inOut(Easing.ease)
const UNLOCK_MS = 220

type SheetPlaces = (typeof VAULT_SHEETS)[number]

/**
 * One sheet, the block it becomes in small: its kind's disc and a line.
 * `lag` is how late it starts rising, as a share of the
 * opening; `faded` takes it away under the blocks that replace it.
 */
function Sheet({
  at,
  sheet,
  lag,
  faded,
}: {
  at: SharedValue<number>
  sheet: SheetPlaces
  lag: number
  faded: SharedValue<number>
}) {
  const theme = useTheme()
  const { kind, rest, peek, out } = sheet
  const { disc, line } = VAULT_SHEET
  const { icon: Icon, tone } = KIND_LOOK[kind]
  const moved = useAnimatedStyle(() => {
    // Past the rocking, this sheet's own share of the opening.
    const risen = Math.min(1, Math.max(0, (at.value - PEEK - lag) / (1 - lag)))
    const here = at.value <= PEEK ? at.value : PEEK + risen
    return {
      opacity: 1 - faded.value,
      transform: [{ translateY: interpolate(here, STOPS, [rest, peek, out]) }],
    }
  })
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: VAULT_SHEET.left,
          top: VAULT_SHEET.top,
          width: VAULT_SHEET.width,
          height: VAULT_SHEET.height,
          borderRadius: VAULT_SHEET.radius,
          backgroundColor: '#ffffff',
          boxShadow:
            '0 0 0 0.5px rgba(15, 23, 42, 0.08), 0 -2px 8px rgba(15, 23, 42, 0.12)',
        },
        moved,
      ]}
    >
      <View
        style={{
          position: 'absolute',
          left: disc.left,
          top: disc.top,
          width: disc.size,
          height: disc.size,
          borderRadius: disc.size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: mix(theme[tone], '#ffffff', 0.18),
        }}
      >
        <Icon size={disc.icon} color={theme[tone]} />
      </View>
      <View
        style={{
          position: 'absolute',
          ...line,
          borderRadius: line.height / 2,
          backgroundColor: mix(theme.primary, '#ffffff', 0.2),
        }}
      />
    </Animated.View>
  )
}

/**
 * The closed vault: a blue folder whose sheets stick out, alone on the page,
 * the web's drawing (`@capi/shared/vault-folder`; the owner's « Dossier »,
 * 2026-12-28). At rest the sheets and the flap rock; it stays so while the vault asks who is there; once it
 * said yes the flap falls open and the sheets rise; `leaving`, drawn over
 * the open vault, sinks and fades while the folders fly out of it. With
 * « Réduire les animations » nothing rocks. `mark` is what the flap
 * carries: the padlock, or the arrow of « Mes données », the same folder
 * taken away (#1784), which never opens.
 */
export function VaultFolder({
  phase,
  mark = 'lock',
}: {
  phase: VaultPhase
  mark?: 'lock' | 'download'
}) {
  const theme = useTheme()
  const still = useReducedMotion()
  const opened = phase === 'ok' || phase === 'leaving'
  const at = useSharedValue(phase === 'leaving' ? OPEN : REST)
  const gone = useSharedValue(0)
  const faded = useSharedValue(0)
  const unlocked = useSharedValue(1)
  const back = mix(theme.primary, '#000000', 0.8)

  useEffect(() => {
    cancelAnimation(at)
    if (opened)
      at.value = withTiming(OPEN, { duration: VAULT_OK_MS, easing: OUT })
    else if (still) at.value = REST
    else {
      at.value = REST
      at.value = withRepeat(
        withTiming(PEEK, { duration: VAULT_IDLE_MS, easing: IN_OUT }),
        -1,
        true,
      )
    }
    if (phase === 'ok') {
      unlocked.value = 0
      unlocked.value = withTiming(1, { duration: UNLOCK_MS, easing: OUT })
    }
    if (phase === 'leaving') {
      faded.value = withTiming(1, { duration: VAULT_SHEETS_FADE_MS })
      gone.value = withDelay(
        VAULT_LEAVE_DELAY_MS,
        withTiming(1, { duration: VAULT_LEAVE_MS, easing: OUT }),
      )
    }
    return () => cancelAnimation(at)
  }, [phase, opened, still, at, gone, faded, unlocked])

  const whole = useAnimatedStyle(() => ({
    opacity: 1 - gone.value,
    transform: [{ scale: 1 - (1 - VAULT_LEAVE_SCALE) * gone.value }],
  }))
  // The padlock opens first, with a small pop: it is why the flap falls.
  const lock = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(unlocked.value, [0, 0.6, 1], [0.8, 1.12, 1]) },
    ],
  }))
  const flap = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      {
        rotateX: `${interpolate(at.value, STOPS, [0, VAULT_FLAP.rest, VAULT_FLAP.open])}deg`,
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
        <Sheet
          key={sheet.kind}
          at={at}
          sheet={sheet}
          lag={VAULT_SHEET_LAG[index] ?? 0}
          faded={faded}
        />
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
        {mark === 'download' ? (
          <Download size={44} color={theme.onPrimary} />
        ) : opened ? (
          <Animated.View style={lock}>
            <LockKeyholeOpen size={44} color={theme.onPrimary} />
          </Animated.View>
        ) : (
          <LockKeyhole size={44} color={theme.onPrimary} />
        )}
      </Animated.View>
    </Animated.View>
  )
}
