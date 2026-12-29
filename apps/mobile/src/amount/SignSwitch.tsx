import type { AmountSign } from '@capi/shared/amounts'
import { Minus, Plus } from 'lucide-react-native'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'

const WIDTH = 58
const HEIGHT = 84
const DISC = 46
/** What parts it from the figure. */
export const SIGN_GAP = 10
/** Its width with that gap. */
export const SIGN_ROOM = WIDTH + SIGN_GAP
/** What they turn around; the disc in front is then level with the figure. */
const MIDDLE = { x: 27, y: 30.5 }
/** From there to the disc in front, down and to the right. */
const FRONT = { x: 8, y: 11.5 }
/** The sign that waits: smaller, a little further out. */
const WAITING = { scale: 0.66, x: -4, y: -3 }
/** Beside a smaller figure, a field or on a coloured card. */
const SMALL = 0.8
export const SMALL_SIGN = WIDTH * SMALL
const SPRING = { mass: 0.6, stiffness: 190, damping: 15 }

/**
 * The sign of a balance, which may be below zero (#1635): the one in effect on
 * a blue disc against the figure, the other small and grey behind it, up and
 * to the left. A tap and they trade places, half a turn around each other; a
 * second tap goes on to the first. `cardInk`: on a card of that colour, its
 * disc white. The web's `SignSwitch`.
 */
export function SignSwitch({
  sign,
  onTurn,
  label = 'À découvert',
  onPage = false,
  cardInk,
}: {
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
  /** What « − » means, for VoiceOver. */
  label?: string
  /** On the panel itself, beside a field. */
  onPage?: boolean
  cardInk?: string
}) {
  const theme = useTheme()
  const out = sign === 'out'
  const scale = cardInk || onPage ? SMALL : 1
  const look: Look = cardInk
    ? { on: '#ffffff', onInk: cardInk, off: '#ffffff40', offInk: '#ffffff' }
    : {
        on: theme.primary,
        onInk: theme.onPrimary,
        off: onPage ? theme.card : mix(theme.foreground, theme.card, 0.08),
        offInk: theme.muted,
      }
  const halves = useHalfTurns(sign)
  return (
    <Press
      sink={0.94}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: out }}
      onPress={() => {
        haptic.choice()
        onTurn(out ? 'in' : 'out')
      }}
      style={{ width: WIDTH * scale, height: HEIGHT * scale }}
    >
      <View
        style={{
          width: WIDTH,
          height: HEIGHT,
          transform: [{ scale }],
          transformOrigin: 'top left',
        }}
      >
        <Disc own="in" halves={halves} look={look} />
        <Disc own="out" halves={halves} look={look} />
      </View>
    </Press>
  )
}

/** Half turns made: always the same way round, whoever turns it. */
function useHalfTurns(sign: AmountSign): SharedValue<number> {
  const start = sign === 'out' ? 1 : 0
  const goal = useRef({ sign, halves: start })
  const halves = useSharedValue(start)
  useEffect(() => {
    if (goal.current.sign === sign) return
    goal.current = { sign, halves: goal.current.halves + 1 }
    halves.value = withSpring(goal.current.halves, SPRING)
  }, [sign, halves])
  return halves
}

/** The disc in effect and its sign, the one that waits and its sign. */
interface Look {
  on: string
  onInk: string
  off: string
  offInk: string
}

/** A sign on its disc: in front and blue, or behind, small and grey. */
function Disc({
  own,
  halves,
  look,
}: {
  own: AmountSign
  halves: SharedValue<number>
  look: Look
}) {
  const Icon = own === 'in' ? Plus : Minus
  const from = own === 'in' ? 0 : 1
  const { on, off } = look
  const disc = useAnimatedStyle(() => {
    const angle = (halves.value - from) * Math.PI
    // 1 in front, 0 behind.
    const front = (1 + Math.cos(angle)) / 2
    const back = 1 - front
    return {
      zIndex: front > 0.5 ? 1 : 0,
      backgroundColor: interpolateColor(front, [0.3, 0.7], [off, on]),
      transform: [
        {
          translateX:
            FRONT.x * Math.cos(angle) -
            FRONT.y * Math.sin(angle) +
            WAITING.x * back,
        },
        {
          translateY:
            FRONT.x * Math.sin(angle) +
            FRONT.y * Math.cos(angle) +
            WAITING.y * back,
        },
        { scale: 1 - (1 - WAITING.scale) * back },
      ],
    }
  })
  const lit = useAnimatedStyle(() => ({
    opacity: (1 + Math.cos((halves.value - from) * Math.PI)) / 2,
  }))
  const quiet = useAnimatedStyle(() => ({
    opacity: (1 - Math.cos((halves.value - from) * Math.PI)) / 2,
  }))
  const middle = { position: 'absolute' } as const
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: MIDDLE.y - DISC / 2,
          left: MIDDLE.x - DISC / 2,
          width: DISC,
          height: DISC,
          borderRadius: DISC / 2,
          alignItems: 'center',
          justifyContent: 'center',
        },
        disc,
      ]}
    >
      <Animated.View style={[middle, quiet]}>
        <Icon size={23} strokeWidth={2.8} color={look.offInk} />
      </Animated.View>
      <Animated.View style={[middle, lit]}>
        <Icon size={23} strokeWidth={2.8} color={look.onInk} />
      </Animated.View>
    </Animated.View>
  )
}
