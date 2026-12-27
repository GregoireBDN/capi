import { useEffect, useRef } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import { StyleSheet, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import type { Place } from '#/lib/opening'
import { COVERS_IN_MS, leavingBy, waitBeforeLeaving } from '#/lib/opening'
import { useTheme } from '#/lib/theme'
import {
  DOT_AT_FOOT,
  DOT_ON_I,
  DOT_RADIUS,
  MARK_BOX,
  NAME_API,
  NAME_BOX,
  NAME_C,
} from '#/ui/brand'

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

/** The dot's two places in the name's box, in points. */
const inBox = (at: { x: number; y: number }) => ({
  x: (at.x - NAME_BOX.x) * U,
  y: (at.y - NAME_BOX.y) * U,
})
const FOOT = inBox(DOT_AT_FOOT)
const ON_I = inBox(DOT_ON_I)
const DOT = DOT_RADIUS * 2 * U

/** The dot waits by bouncing this high, and leaps to the « i » over an arc. */
const BOUNCE = 170 * U
const ARC = 120 * U
/** « api » comes from behind the « C ». */
const SLIDE = 90 * U

const HALF_BEAT = 380
const OPEN_MS = 360
const CARRY_MS = 300
const MELT_MS = 240
const FADE_MS = 200
/** How long a page has to say where its name is. */
const ASK_MS = 150

const EASE = Easing.bezier(0.3, 0, 0.2, 1)
/** The fade is all « Réduire les animations » keeps: it must still be seen. */
const ALWAYS = ReduceMotion.Never
const IN = { duration: COVERS_IN_MS, reduceMotion: ALWAYS }

/**
 * The opening as it is drawn (#1529): the launch screen's mark in the middle,
 * its dot bouncing while Capi waits; then the mark opens into the name, the
 * dot leaping onto the « i », and the name goes to the page's own or melts
 * into the page. A failure only fades the mark away.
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
  const open = useSharedValue(0)
  const carry = useSharedValue(0)
  const seen = useSharedValue(again ? 0 : 1)
  const veil = useSharedValue(again ? 0 : 1)
  const to = useSharedValue({ x: 0, y: 0, scale: 1 })

  useEffect(() => {
    if (again) {
      seen.value = withTiming(1, IN)
      veil.value = withTiming(1, IN)
    }
    if (!still)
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
    return () => cancelAnimation(beat)
  }, [again, still, beat, seen, veil])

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
      beat.value = withTiming(0, { duration: 120 })
      open.value = withTiming(1, { duration: OPEN_MS, easing: EASE })
      after(OPEN_MS, () => void goOn())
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
  const nameStyle = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [
      { translateX: CLOSED.x * (1 - open.value) + to.value.x * carry.value },
      { translateY: CLOSED.y * (1 - open.value) + to.value.y * carry.value },
      { scale: 1 + (to.value.scale - 1) * carry.value },
    ],
  }))
  const lettersStyle = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0.15, 0.75], [0, 1], 'clamp'),
    transform: [{ translateX: -SLIDE * (1 - open.value) }],
  }))
  const dotStyle = useAnimatedStyle(() => {
    const along = open.value
    return {
      transform: [
        { translateX: FOOT.x + (ON_I.x - FOOT.x) * along },
        {
          translateY:
            FOOT.y +
            (ON_I.y - FOOT.y) * along -
            ARC * Math.sin(Math.PI * along) -
            BOUNCE * beat.value * (1 - along),
        },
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
      <Animated.View style={[styles.name, nameStyle]}>
        <Svg width={WIDTH} height={HEIGHT} viewBox={BOX}>
          <Path d={NAME_C} fill={theme.foreground} />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, lettersStyle]}>
          <Svg width={WIDTH} height={HEIGHT} viewBox={BOX}>
            <Path d={NAME_API} fill={theme.foreground} />
          </Svg>
        </Animated.View>
        <Animated.View
          style={[styles.dot, { backgroundColor: theme.primary }, dotStyle]}
        />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
  name: { width: WIDTH, height: HEIGHT },
  dot: {
    position: 'absolute',
    left: -DOT / 2,
    top: -DOT / 2,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
})
