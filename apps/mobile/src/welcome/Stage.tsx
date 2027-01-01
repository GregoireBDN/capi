import { ChevronLeft } from 'lucide-react-native'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Name } from '#/ui/Wordmark'
import { useInk } from './ink'

/** The widest the column gets, on a tablet or in a browser. */
const WIDEST = 460
/** How long a screen takes to open over the one before. */
export const OPENING = 650

/** Where the finger was, in the window: the circle opens from there. */
export interface Origin {
  x: number
  y: number
}

/**
 * One screen of the welcome over the one before (the owner's « Plein
 * bleu », 2026-12-27): it opens as a circle from the key just touched. The
 * circle is a round window that grows, the screen inside it held still.
 * With reduced motion, or for the first screen, it is just there.
 */
export function Layer({
  origin,
  width,
  height,
  children,
}: {
  origin: Origin | null
  /** The room the welcome has, measured: a strip may sit above it. */
  width: number
  height: number
  children: ReactNode
}) {
  const still = useReducedMotion()
  const far = Math.hypot(width, height)
  const opens = origin !== null && !still
  const radius = useSharedValue(opens ? 0 : far)
  useEffect(() => {
    if (!opens) return
    radius.value = withTiming(far, {
      duration: OPENING,
      easing: Easing.bezier(0.6, 0, 0.2, 1),
    })
  }, [opens, far, radius])
  const x = origin?.x ?? width / 2
  const y = origin?.y ?? height / 2
  const hole = useAnimatedStyle(() => ({
    left: x - radius.value,
    top: y - radius.value,
    width: radius.value * 2,
    height: radius.value * 2,
    borderRadius: radius.value,
  }))
  const held = useAnimatedStyle(() => ({
    left: radius.value - x,
    top: radius.value - y,
  }))
  return (
    <Animated.View style={[{ position: 'absolute', overflow: 'hidden' }, hole]}>
      <Animated.View style={[{ position: 'absolute', width, height }, held]}>
        {children}
      </Animated.View>
    </Animated.View>
  )
}

/** A large pale circle of the background, drifting slowly. */
function Drift({
  size,
  color,
  place,
  late = false,
}: {
  size: number
  color: string
  place: { top?: number; right?: number; bottom?: number; left?: number }
  late?: boolean
}) {
  const still = useReducedMotion()
  const at = useSharedValue(late ? 1 : 0)
  useEffect(() => {
    if (still) return
    at.value = withRepeat(
      withTiming(late ? 0 : 1, {
        duration: 11000,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true,
    )
  }, [still, late, at])
  const moved = useAnimatedStyle(() => ({
    transform: [
      { translateX: -14 * at.value },
      { translateY: 10 * at.value },
      { scale: 1 + 0.08 * at.value },
    ],
  }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          ...place,
        },
        moved,
      ]}
    />
  )
}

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

/** The two circles behind a screen in the welcome's blue. */
export function Drifts() {
  const ink = useInk()
  const { width } = useWindowDimensions()
  const side = Math.min(width, 600)
  return (
    <>
      <Drift
        size={side * 0.7}
        color={ink.circle}
        place={{ top: 40, right: -side * 0.22 }}
      />
      <Drift
        late
        size={side * 0.54}
        color={ink.circle}
        place={{ bottom: 60, left: -side * 0.2 }}
      />
    </>
  )
}

/**
 * A screen of the welcome: its background (the action colour, or the pale
 * page for « Ton mois »), its own bar with Capi's name and « Passer », the
 * step's parts, and where one is of the four steps. With `onBack`, a
 * screen alone (the « Code anti-oubli » from Réglages): a way back on the
 * left, the name in the middle, no « Passer » and no steps.
 */
export function Screen({
  step,
  onSkip,
  onBack,
  full = false,
  foot,
  children,
}: {
  step?: 1 | 2 | 3 | 4
  onSkip?: () => void
  onBack?: () => void
  /** A lot on it: as high as it can, its parts closer. */
  full?: boolean
  /** The keys of a screen that scrolls: they stay under it. */
  foot?: ReactNode
  children: ReactNode
}) {
  const ink = useInk()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: ink.page, overflow: 'hidden' }}>
      <Drifts />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            alignSelf: 'center',
            width: '100%',
            maxWidth: WIDEST,
            paddingHorizontal: 20,
            paddingTop: insets.top + 6,
            paddingBottom: foot ? 12 : insets.bottom + 10,
          }}
        >
          <View
            style={{
              minHeight: 48,
              flexDirection: 'row',
              alignItems: 'center',
              // Alone in the bar (an admin's message), the name is centred.
              justifyContent: onBack || onSkip ? 'space-between' : 'center',
            }}
          >
            {onBack && (
              <Press
                accessibilityLabel="Retour"
                onPress={() => {
                  haptic.key()
                  onBack()
                }}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ink.veil,
                }}
              >
                <ChevronLeft size={24} color={ink.text} />
              </Press>
            )}
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="Capi"
            >
              <Name height={26} color={ink.blue ? ink.text : undefined} />
            </View>
            {onBack && <View style={{ width: 44 }} />}
            {onSkip && (
              <Press
                onPress={() => {
                  haptic.key()
                  onSkip()
                }}
                style={{
                  minHeight: 44,
                  paddingLeft: 12,
                  justifyContent: 'center',
                }}
              >
                <T size={17} weight={500} color={ink.soft}>
                  Passer
                </T>
              </Press>
            )}
          </View>
          <View
            style={{ flex: 1, gap: full ? 12 : 16, paddingTop: full ? 8 : 28 }}
          >
            <View style={{ flexGrow: 0.7, marginBottom: full ? -12 : -16 }} />
            {children}
          </View>
          {!foot && step && <Dots step={step} />}
        </ScrollView>
        {foot && (
          <View
            style={{
              alignSelf: 'center',
              width: '100%',
              maxWidth: WIDEST,
              paddingTop: 10,
              paddingHorizontal: 20,
              paddingBottom: insets.bottom + 10,
            }}
          >
            {foot}
            {step && <Dots step={step} />}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  )
}

/** Which of the four steps the screen is in. */
function Dots({ step }: { step: 1 | 2 | 3 | 4 }) {
  const theme = useTheme()
  const ink = useInk()
  const lit = ink.blue ? ink.text : theme.primary
  return (
    <View
      accessible
      accessibilityLabel={`Étape ${step} sur 4`}
      style={{
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
        paddingTop: 16,
        paddingBottom: 4,
      }}
    >
      {[1, 2, 3, 4].map((dot) => (
        <View
          key={dot}
          style={{
            height: 6,
            width: dot === step ? 22 : 6,
            borderRadius: 3,
            backgroundColor: dot === step ? lit : ink.track,
          }}
        />
      ))}
    </View>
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
 * screen that has both.
 */
export function KeyPair({ back, on }: { back: ReactNode; on: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}>{back}</View>
      <View style={{ flex: 1 }}>{on}</View>
    </View>
  )
}
