import { DEMO_KEYS, DEMO_STEPS, demoLasts } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { ArrowRight, RotateCcw, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { EdgeSwipe } from '#/welcome/EdgeSwipe'
import { useInk } from '#/welcome/ink'
import { Drifts, KeyPair, Rise } from '#/welcome/Stage'
import { DemoEnd } from './DemoEnd'
import { PaleKey } from './PaleKey'
import { Stage } from './Stage'
import { DEVICE, useDemo } from './use-demo'

/**
 * « Voir un exemple », guided (#1913, the owner's « Petit téléphone sur
 * fond bleu », 2027-01-01), as on the web on a phone: « Suivant » plays one
 * gesture of Capi, made by a finger. Words on top, Capi in small under
 * them, the two keys at the foot, all of it on the screen.
 */
export function GuidedDemo({ onLeave }: { onLeave: () => void }) {
  const ink = useInk()
  const insets = useSafeAreaInsets()
  const { turn, play, ended, open } = useDemo()
  const back = () => {
    if (ended) open(play.step)
    else if (play.step > 0) open(play.step - 1)
    else onLeave()
  }
  return (
    <View style={{ flex: 1, backgroundColor: ink.page, overflow: 'hidden' }}>
      <Drifts />
      <View
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: 460,
          paddingHorizontal: 20,
          paddingTop: insets.top + 10,
          paddingBottom: insets.bottom + 10,
        }}
      >
        {ended ? (
          <DemoEnd onMine={onLeave} onAgain={() => open(0)} />
        ) : (
          <>
            <Progress key={`played-${turn}`} play={play} />
            <TopKeys
              seen={play.over}
              onAgain={() => open(play.step)}
              onLeave={onLeave}
            />
            <Words key={`said-${play.step}`} step={play.step} />
            <Room play={play} turn={turn} />
            <KeyPair
              back={<PaleKey label={DEMO_KEYS.back} onPress={back} />}
              on={
                <NextKey
                  calls={play.over}
                  onPress={() => open(play.step + 1)}
                />
              }
            />
          </>
        )}
      </View>
      <EdgeSwipe onBack={back} />
    </View>
  )
}

/** One part a step: the one being played fills in as it plays. */
function Progress({ play: { step } }: { play: DemoPlay }) {
  const ink = useInk()
  return (
    <View
      accessible
      accessibilityLabel={`Étape ${step + 1} sur ${DEMO_STEPS.length}`}
      style={{ flexDirection: 'row', gap: 6 }}
    >
      {DEMO_STEPS.map(({ title }, at) => (
        <View
          key={title}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            overflow: 'hidden',
            backgroundColor: ink.track,
          }}
        >
          {at <= step && <Filled ms={at < step ? 0 : demoLasts(at, DEVICE)} />}
        </View>
      ))}
    </View>
  )
}

function Filled({ ms }: { ms: number }) {
  const ink = useInk()
  const still = useReducedMotion()
  const share = useSharedValue(ms > 0 && !still ? 0 : 1)
  useEffect(() => {
    share.value = withTiming(1, { duration: ms, easing: Easing.linear })
  }, [ms, share])
  const width = useAnimatedStyle(() => ({ width: `${share.value * 100}%` }))
  return (
    <Animated.View
      style={[{ height: '100%', backgroundColor: ink.text }, width]}
    />
  )
}

/** « Revoir » once the gesture was seen, and « Quitter », always there. */
function TopKeys({
  seen,
  onAgain,
  onLeave,
}: {
  seen: boolean
  onAgain: () => void
  onLeave: () => void
}) {
  const ink = useInk()
  const key = {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  } as const
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
        marginBottom: 8,
      }}
    >
      <View
        style={{ opacity: seen ? 1 : 0 }}
        pointerEvents={seen ? 'auto' : 'none'}
        accessibilityElementsHidden={!seen}
        importantForAccessibility={seen ? 'auto' : 'no-hide-descendants'}
      >
        <Press
          accessibilityLabel={DEMO_KEYS.again}
          onPress={() => {
            haptic.key()
            onAgain()
          }}
          style={{ ...key, paddingRight: 12 }}
        >
          <RotateCcw size={18} color={ink.soft} />
          <T size={17} weight={500} color={ink.soft}>
            {DEMO_KEYS.again}
          </T>
        </Press>
      </View>
      <Press
        accessibilityLabel={DEMO_KEYS.leave}
        onPress={() => {
          haptic.key()
          onLeave()
        }}
        style={{
          ...key,
          borderRadius: 22,
          paddingLeft: 12,
          paddingRight: 16,
          backgroundColor: ink.veil,
        }}
      >
        <X size={18} color={ink.text} />
        <T size={17} weight={600} color={ink.text}>
          {DEMO_KEYS.leave}
        </T>
      </Press>
    </View>
  )
}

/** What the step shows, in a few words. */
function Words({ step }: { step: number }) {
  const ink = useInk()
  const { width } = useWindowDimensions()
  const title = DEMO_STEPS[step].title
  const line = DEMO_STEPS[step].line(DEVICE)
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${title} ${line}`)
  }, [title, line])
  return (
    <View style={{ gap: 6, paddingBottom: 16 }}>
      <Rise at={0}>
        <T
          size={Math.min(35, width * 0.086)}
          weight={600}
          color={ink.text}
          accessibilityRole="header"
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ letterSpacing: -0.9 }}
        >
          {title}
        </T>
      </Rise>
      <Rise at={1}>
        <T
          size={17}
          color={ink.soft}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{
            lineHeight: 22,
            // Two lines on a narrow phone, where some need them: Capi in
            // small keeps its place from a step to the next.
            minHeight: width < 390 ? 44 : undefined,
          }}
        >
          {line}
        </T>
      </Rise>
    </View>
  )
}

/** The room left between the words and the keys, for Capi in small. */
function Room({ play, turn }: { play: DemoPlay; turn: number }) {
  const [room, setRoom] = useState<{ width: number; height: number }>()
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setRoom({ width: layout.width, height: layout.height })
      }
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
      }}
    >
      {room && <Stage play={play} turn={turn} room={room} />}
    </View>
  )
}

/** « Suivant »: it calls once the gesture was seen. */
function NextKey({ calls, onPress }: { calls: boolean; onPress: () => void }) {
  const theme = useTheme()
  const still = useReducedMotion()
  const nudge = useSharedValue(0)
  useEffect(() => {
    nudge.value = 0
    if (!calls || still) return
    const to = (share: number, duration: number) =>
      withTiming(share, { duration, easing: Easing.inOut(Easing.ease) })
    nudge.value = withDelay(
      1000,
      withRepeat(withSequence(to(1, 480), to(0, 480), to(0, 1440)), -1),
    )
  }, [calls, still, nudge])
  const halo = useAnimatedStyle(() => ({
    opacity: nudge.value * 0.28,
    transform: [
      { scaleX: 1 + nudge.value * 0.07 },
      { scaleY: 1 + nudge.value * 0.22 },
    ],
  }))
  const points = useAnimatedStyle(() => ({
    transform: [{ translateX: nudge.value * 5 }],
  }))
  return (
    <View>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            borderRadius: 27,
            backgroundColor: theme.onPrimary,
          },
          halo,
        ]}
      />
      <Press
        accessibilityLabel={DEMO_KEYS.next}
        onPress={() => {
          haptic.open()
          onPress()
        }}
        style={{
          minHeight: 54,
          borderRadius: 27,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          backgroundColor: theme.onPrimary,
        }}
      >
        <T weight={600} color={theme.primary}>
          {DEMO_KEYS.next}
        </T>
        <Animated.View style={points}>
          <ArrowRight size={20} color={theme.primary} />
        </Animated.View>
      </Press>
    </View>
  )
}
