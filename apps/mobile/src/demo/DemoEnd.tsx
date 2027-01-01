import { DEMO_END } from '@capi/shared/guided-demo'
import { useEffect, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { seeExample } from '#/lib/example-visit'
import { haptic } from '#/lib/haptics'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { useInk } from '#/welcome/ink'
import { Key } from '#/welcome/parts'
import { Foot, Rise } from '#/welcome/Stage'
import { PaleKey } from './PaleKey'

/** After the last gesture: one's own figures, or Capi whole to walk in. */
export function DemoEnd({
  onMine,
  onAgain,
}: {
  onMine: () => void
  onAgain: () => void
}) {
  const ink = useInk()
  const still = useReducedMotion()
  const size = Math.min(136, useWindowDimensions().width * 0.34)
  const [opening, setOpening] = useState(false)
  return (
    <Animated.View
      entering={still ? undefined : FadeIn.duration(300)}
      style={{ flex: 1 }}
    >
      <View style={{ flex: 1 }} />
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={DEMO_END.title}
        style={{ flexDirection: 'row', alignItems: 'flex-end' }}
      >
        <T
          size={size}
          weight="figure"
          color={ink.text}
          maxFontSizeMultiplier={1}
        >
          {DEMO_END.title}
        </T>
        <FallingDot size={size * 0.17} foot={size * 0.27} color={ink.text} />
      </View>
      <Rise at={1}>
        <T size={20} color={ink.soft}>
          {DEMO_END.line}
        </T>
      </Rise>
      <Foot>
        <Key
          label={DEMO_END.mine}
          onPress={() => {
            haptic.open()
            onMine()
          }}
        />
        <PaleKey label={DEMO_END.again} onPress={onAgain} />
        <Key
          quiet
          label={DEMO_END.free}
          busy={opening}
          onPress={() => {
            setOpening(true)
            seeExample().catch(() => {
              setOpening(false)
              toastFailed('Exemple pas ouvert, réessaie')
            })
          }}
        />
      </Foot>
    </Animated.View>
  )
}

/** The dot of « À toi. » falls and bounces. */
function FallingDot({
  size,
  foot,
  color,
}: {
  size: number
  /** From the foot of the letters' line to where they stand. */
  foot: number
  color: string
}) {
  const still = useReducedMotion()
  const drop = useSharedValue(still ? 0 : -420)
  useEffect(() => {
    if (still) return
    const to = (y: number, duration: number, falls: boolean) =>
      withTiming(y, {
        duration,
        easing: falls ? Easing.in(Easing.quad) : Easing.out(Easing.quad),
      })
    drop.value = withDelay(
      350,
      withSequence(to(0, 420, true), to(-26, 160, false), to(0, 160, true)),
    )
  }, [still, drop])
  const falling = useAnimatedStyle(() => ({
    transform: [{ translateY: drop.value }],
  }))
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          marginLeft: size * 0.35,
          marginBottom: foot,
          backgroundColor: color,
        },
        falling,
      ]}
    />
  )
}
