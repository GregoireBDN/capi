import { useEffect, useRef } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import type { Place } from '#/lib/opening'
import { COVERS_IN_MS, leavingBy, waitBeforeLeaving } from '#/lib/opening'
import { useTheme } from '#/lib/theme'
import {
  DOT_ON_I,
  DOT_RADIUS,
  MARK_BOX,
  NAME_A,
  NAME_BOX,
  NAME_C,
  NAME_I,
  NAME_P,
} from '@capi/shared/brand'
import { dotAt, letterAt } from './hops'

/** The launch screen's mark, in points (`imageWidth` in `app.json`). */
const MARK_WIDTH = 120
/** Points per unit of the font, at that size. */
const U = MARK_WIDTH / MARK_BOX.width
const WIDTH = NAME_BOX.width * U
const HEIGHT = NAME_BOX.height * U
const BOX = `${NAME_BOX.x} ${NAME_BOX.y} ${NAME_BOX.width} ${NAME_BOX.height}`

/** How far the name's middle is from the mark's: closed, the mark is centred. */
const CLOSED = {
  x: (NAME_BOX.x + NAME_BOX.width / 2 - MARK_BOX.x - MARK_BOX.width / 2) * U,
  y: (NAME_BOX.y + NAME_BOX.height / 2 - MARK_BOX.y - MARK_BOX.height / 2) * U,
}

const DOT = DOT_RADIUS * 2 * U
/** The letters after the « C », in the order the dot meets them. */
const LETTERS = [NAME_A, NAME_P, NAME_I]

/** The dot waits by bouncing this high over the foot of the « C », in units. */
const BOUNCE = 170
/** On the ground it flattens this much, as on a letter. */
const GROUND = 0.18
/** Caught over the « i », it sinks this far (units) and comes back. */
const SINK = 26

const HALF_BEAT = 380
/** The three bounces, from the foot of the « C » to the « i ». */
const OPEN_MS = 780
/** The dot settles over the « i » before the name leaves. */
const SETTLE_MS = 140
const CARRY_MS = 300
/** The dot grows until the screen is blue, before a blue page. */
const FLOOD_MS = 520
/** The name turns to the blue's type colour as the blue passes under it. */
const TURNS_AFTER_MS = 120
const TURNS_MS = 280
/** Where the dot is over the « i », from the middle of the name. */
const DOT_FROM_MIDDLE = {
  x: (DOT_ON_I.x - NAME_BOX.x - NAME_BOX.width / 2) * U,
  y: (DOT_ON_I.y - NAME_BOX.y - NAME_BOX.height / 2) * U,
}
const MELT_MS = 240
const FADE_MS = 200
/** How long a page has to say where its name is. */
const ASK_MS = 150

const EASE = Easing.bezier(0.3, 0, 0.2, 1)
/** The fade is all « Réduire les animations » keeps: it must still be seen. */
const ALWAYS = ReduceMotion.Never
const IN = { duration: COVERS_IN_MS, reduceMotion: ALWAYS }

/** One letter after the « C »: it comes up as the dot flies to it. */
function Letter({
  open,
  letter,
  fill,
}: {
  open: SharedValue<number>
  letter: number
  fill: string
}) {
  const style = useAnimatedStyle(() => {
    const now = letterAt(open.value, letter)
    return { opacity: now.seen, transform: [{ translateY: now.under * U }] }
  })
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={WIDTH} height={HEIGHT} viewBox={BOX}>
        <Path d={LETTERS[letter]} fill={fill} />
      </Svg>
    </Animated.View>
  )
}

/**
 * The opening as it is drawn (#1529): the launch screen's mark in the middle,
 * its dot bouncing while Capi waits; then the mark opens into the name, the
 * dot bouncing on the « a », on the « p », and stopping over the « i », each
 * letter coming up as the dot flies to it (`hops.ts`); and the name goes to
 * the page's own or melts into the page. Before a blue page (the sign-in,
 * the lock: the owner's « Tout bleu », 2026-12-30) the dot first grows from
 * the « i » until the screen is blue, the name turning to the blue's type
 * colour. A failure only fades the mark away.
 */
export function Scene({
  arrived,
  failed,
  again,
  findName,
  onDrawn,
  onGone,
}: {
  /** The first page is ready under the cover. */
  arrived: boolean
  failed: boolean
  /** Back over an error screen: it fades in. */
  again: boolean
  findName: () => Promise<Place | null>
  onDrawn?: () => void
  onGone: () => void
}) {
  const theme = useTheme()
  const still = useReducedMotion()
  const size = useRef({ width: 0, height: 0 })
  const since = useRef(Date.now())
  const beat = useSharedValue(0)
  // The first frame is the launch screen's: round, then it flattens.
  const warm = useSharedValue(0)
  const rest = useSharedValue(0)
  const open = useSharedValue(0)
  const carry = useSharedValue(0)
  const seen = useSharedValue(again ? 0 : 1)
  const veil = useSharedValue(again ? 0 : 1)
  const to = useSharedValue({ x: 0, y: 0, scale: 1 })
  const flood = useSharedValue(0)
  const turned = useSharedValue(0)
  const window = useWindowDimensions()
  // Wide enough to cover the screen from wherever the dot is.
  const wide = 2 * Math.hypot(window.width, window.height)

  useEffect(() => {
    if (again) {
      seen.value = withTiming(1, IN)
      veil.value = withTiming(1, IN)
    }
    if (!still) {
      warm.value = withTiming(1, { duration: HALF_BEAT })
      beat.value = withRepeat(
        withSequence(
          withTiming(1, {
            duration: HALF_BEAT,
            easing: Easing.out(Easing.quad),
          }),
          withTiming(0, {
            duration: HALF_BEAT,
            easing: Easing.in(Easing.quad),
          }),
        ),
        -1,
      )
    }
    return () => cancelAnimation(beat)
  }, [again, still, beat, warm, seen, veil])

  /** The dot grows until the screen is blue, the name turning with it. */
  function turnBlue() {
    flood.value = withTiming(1, {
      duration: FLOOD_MS,
      easing: Easing.bezier(0.6, 0, 0.3, 1),
    })
    turned.value = withDelay(
      TURNS_AFTER_MS,
      withTiming(1, { duration: TURNS_MS }),
    )
  }

  useEffect(() => {
    if (!arrived) return
    const timers: ReturnType<typeof setTimeout>[] = []
    const after = (ms: number, run: () => void) =>
      timers.push(setTimeout(run, ms))
    let over = false
    /** Where the name is on the page; a page that never says does not hold. */
    const ask = () =>
      Promise.race([
        findName(),
        new Promise<null>((none) => after(ASK_MS, () => none(null))),
      ])

    function fade() {
      seen.value = withTiming(0, { duration: FADE_MS, reduceMotion: ALWAYS })
      veil.value = withTiming(0, { duration: FADE_MS, reduceMotion: ALWAYS })
      after(FADE_MS, onGone)
    }
    function carryTo(place: Place) {
      if (place.blue) {
        turnBlue()
        return after(FLOOD_MS, () => carryTo({ ...place, blue: false }))
      }
      to.value = {
        x: place.x + place.width / 2 - size.current.width / 2,
        y: place.y + place.height / 2 - size.current.height / 2,
        scale: place.height / HEIGHT,
      }
      carry.value = withTiming(1, { duration: CARRY_MS, easing: EASE })
      veil.value = withTiming(0, { duration: CARRY_MS - 40 })
      after(CARRY_MS, onGone)
    }
    function melt() {
      to.value = { x: 0, y: 0, scale: 1.06 }
      carry.value = withTiming(1, { duration: MELT_MS, easing: EASE })
      seen.value = withTiming(0, { duration: MELT_MS })
      veil.value = withTiming(0, { duration: MELT_MS })
      after(MELT_MS, onGone)
    }
    /** The name is open: to the page's own, which is drawn by now. */
    async function goOn() {
      const place = await ask()
      if (over) return
      const how = leavingBy({ still, failed, named: place !== null })
      if (how === 'carry' && place) carryTo(place)
      else if (how === 'fade') fade()
      else melt()
    }
    async function leave() {
      // Only the lock is drawn this early: a failure under it is not named.
      const named = (await ask()) !== null
      if (over) return
      if (leavingBy({ still, failed, named }) === 'fade') return fade()
      // The dot leaves from where its bounce has it, under one gravity.
      cancelAnimation(beat)
      open.value = withTiming(1, { duration: OPEN_MS, easing: Easing.linear })
      after(OPEN_MS, () => {
        rest.value = withSequence(
          withTiming(1, { duration: 70 }),
          withSpring(0, { mass: 0.6, stiffness: 260, damping: 9 }),
        )
      })
      after(OPEN_MS + SETTLE_MS, () => void goOn())
    }

    after(
      waitBeforeLeaving({ again, shownFor: Date.now() - since.current }),
      () => void leave(),
    )
    return () => {
      over = true
      timers.forEach(clearTimeout)
    }
    // The leaving runs once, with what was true when the page arrived.
  }, [arrived])

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }))
  const floodStyle = useAnimatedStyle(() => ({
    opacity: flood.value > 0 ? seen.value : 0,
    transform: [{ scale: DOT / wide + (1 - DOT / wide) * flood.value }],
  }))
  const turnedStyle = useAnimatedStyle(() => ({ opacity: turned.value }))
  const inkStyle = useAnimatedStyle(() => ({ opacity: 1 - turned.value }))
  const nameStyle = useAnimatedStyle(() => {
    // The « C » makes room for the letters, slow, fast, slow.
    const closed = 1 - open.value * open.value * (3 - 2 * open.value)
    return {
      opacity: seen.value,
      transform: [
        { translateX: CLOSED.x * closed + to.value.x * carry.value },
        { translateY: CLOSED.y * closed + to.value.y * carry.value },
        { scale: 1 + (to.value.scale - 1) * carry.value },
      ],
    }
  })
  const dotStyle = useAnimatedStyle(() => {
    const at = dotAt(open.value, BOUNCE * beat.value)
    const onGround =
      open.value === 0 ? Math.max(0, 1 - beat.value / 0.12) * warm.value : 0
    const flat = at.flat + GROUND * onGround + 0.12 * rest.value
    return {
      transform: [
        { translateX: (at.x - NAME_BOX.x) * U },
        // Flattened, it keeps its foot where it stands.
        {
          translateY:
            (at.y - NAME_BOX.y + SINK * rest.value) * U + (DOT / 2) * flat,
        },
        { scaleX: 1 + flat * 0.6 },
        { scaleY: 1 - flat },
      ],
    }
  })

  function drawn({ nativeEvent }: LayoutChangeEvent) {
    size.current = nativeEvent.layout
    onDrawn?.()
  }

  return (
    <View
      onLayout={drawn}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Capi s’ouvre"
      style={[StyleSheet.absoluteFill, styles.middle]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.background },
          veilStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.flood,
          {
            width: wide,
            height: wide,
            borderRadius: wide / 2,
            marginLeft: DOT_FROM_MIDDLE.x - wide / 2,
            marginTop: DOT_FROM_MIDDLE.y - wide / 2,
            backgroundColor: theme.primary,
          },
          floodStyle,
        ]}
      />
      <Animated.View style={[styles.name, nameStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, inkStyle]}>
          <Svg width={WIDTH} height={HEIGHT} viewBox={BOX}>
            <Path d={NAME_C} fill={theme.foreground} />
          </Svg>
          {LETTERS.map((path, letter) => (
            <Letter
              key={path}
              open={open}
              letter={letter}
              fill={theme.foreground}
            />
          ))}
        </Animated.View>
        <Animated.View
          style={[styles.dot, { backgroundColor: theme.primary }, dotStyle]}
        />
        {/* The name as a blue page draws it: one colour, the dot too. */}
        <Animated.View style={[StyleSheet.absoluteFill, turnedStyle]}>
          <Svg width={WIDTH} height={HEIGHT} viewBox={BOX}>
            <Path d={NAME_C + LETTERS.join('')} fill={theme.onPrimary} />
            <Circle
              cx={DOT_ON_I.x}
              cy={DOT_ON_I.y}
              r={DOT_RADIUS}
              fill={theme.onPrimary}
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
  name: { width: WIDTH, height: HEIGHT },
  flood: { position: 'absolute', left: '50%', top: '50%' },
  dot: {
    position: 'absolute',
    left: -DOT / 2,
    top: -DOT / 2,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
})
