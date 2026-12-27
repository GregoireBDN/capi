import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import { StyleSheet, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { NO_ANSWER_NOTES } from '#/lib/no-answer'
import { useTheme } from '#/lib/theme'
import { useNoAnswer } from '#/lib/use-no-answer'
import { T } from '#/ui/T'
import { openingWord, placeOf, wordPlace } from './opening/place'
import {
  ERROR_MS,
  LEAVE_MS,
  nextFloor,
  PAGE_MS,
  sceneAt,
} from './opening/scene'
import type { Ending } from './opening/scene'
import { LETTER_C, LETTERS, MARK, RADIUS, VIEW } from './opening/word'

/** How long the server may stay silent before the screen says so. */
const QUIET_MS = 3000
/** The launch screen's mark is 120 wide: the C starts at its size, no jump. */
const UNIT = 120 / MARK.width
const WIDTH = VIEW.width * UNIT
const HEIGHT = VIEW.height * UNIT
/** The word's box, placed so its C is the launch screen's. */
const DOWN = (VIEW.y + VIEW.height / 2 - MARK.y) * UNIT
/** A frame after a pause in the background counts as one frame. */
const LONGEST_FRAME = 64
const GREY = '#9aa0b0'

function Letter({ d, color }: { d: string; color: string }) {
  return (
    <Svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
    >
      <Path d={d} fill={color} />
    </Svg>
  )
}

/** Where the word goes when the page has a name of its own to hand it to. */
function useHandover(root: RefObject<ViewInstance | null>) {
  const place = useSyncExternalStore(wordPlace.subscribe, wordPlace.get)
  const target = useSharedValue<{ x: number; y: number; scale: number } | null>(
    null,
  )
  useEffect(() => {
    if (!place) {
      target.value = null
      return
    }
    placeOf(root.current, (own) => {
      target.value = {
        x: place.x + place.width / 2 - (own.x + own.width / 2),
        y: place.y + place.height / 2 - (own.y + own.height / 2 + DOWN),
        scale: place.width / WIDTH,
      }
    })
  }, [place, root, target])
  return target
}

/**
 * Capi opening (#1350), the owner's « Le C devient Capi »: the launch
 * screen's « C. » with its dot bouncing while the server is asked who is
 * there. Then the dot hops on the a, the p, and settles on the i, and the
 * word goes to its place on the page; with no answer it runs out of breath
 * and the error screen comes. The motion itself is `opening/scene.ts`.
 *
 * It lies over the page, which is drawn under it as soon as `end` is known.
 */
export function Opening({
  end,
  onDone,
}: {
  /** null while the server has not answered. */
  end: Ending | null
  onDone: () => void
}) {
  const theme = useTheme()
  const why = useNoAnswer()
  const still = useReducedMotion()
  const root = useRef<ViewInstance>(null)
  const target = useHandover(root)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    openingWord.set(true)
    return () => openingWord.set(false)
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), QUIET_MS)
    return () => clearTimeout(timer)
  }, [])

  const time = useSharedValue(0)
  const endAt = useSharedValue<number | null>(null)
  const ending = useSharedValue<Ending | null>(null)
  const over = useSharedValue(false)
  useEffect(() => {
    ending.value = end
  }, [end, ending])
  useFrameCallback((frame) => {
    if (over.value) return
    const answered = ending.value
    // Without motion the dot waits on the floor, and the handover is a fade.
    if (!still || answered)
      time.value += Math.min(frame.timeSincePreviousFrame ?? 0, LONGEST_FRAME)
    if (answered && endAt.value === null)
      endAt.value = still
        ? time.value - (answered === 'page' ? PAGE_MS : ERROR_MS) + LEAVE_MS
        : nextFloor(time.value)
    if (sceneAt(time.value, endAt.value, answered ?? 'page').done) {
      over.value = true
      scheduleOnRN(onDone)
    }
  })
  const scene = useDerivedValue(() =>
    sceneAt(time.value, endAt.value, ending.value ?? 'page'),
  )

  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - scene.value.leave }))
  const word = useAnimatedStyle(() => {
    const { leave, slide } = scene.value
    const to = ending.value === 'page' ? target.value : null
    return {
      // Handed to the page's own name, or gone with the backdrop.
      opacity: to ? 1 : 1 - leave,
      transform: [
        { translateX: slide * UNIT + (to ? to.x * leave : 0) },
        { translateY: DOWN + (to ? to.y * leave : 0) },
        {
          scale: to
            ? 1 + (to.scale - 1) * leave
            : 1 + (ending.value === 'page' ? 0.12 * leave : 0),
        },
      ],
    }
  })
  const dot = useAnimatedStyle(() => {
    const { x, y, wide, tall, grey } = scene.value
    return {
      backgroundColor: interpolateColor(grey, [0, 1], [theme.primary, GREY]),
      transform: [
        { translateX: (x - VIEW.x - RADIUS) * UNIT },
        // Squashed, it stays on what it touches.
        { translateY: (y - VIEW.y - RADIUS + (1 - tall) * RADIUS) * UNIT },
        { scaleX: wide },
        { scaleY: tall },
      ],
    }
  })
  const letterStyle = (n: number) => () => {
    'worklet'
    const { down, shown } = scene.value.letters[n]
    return { opacity: shown, transform: [{ translateY: down * UNIT }] }
  }
  const letters = [
    useAnimatedStyle(letterStyle(0)),
    useAnimatedStyle(letterStyle(1)),
    useAnimatedStyle(letterStyle(2)),
  ]

  return (
    <View
      ref={root}
      accessibilityLabel="Capi s’ouvre"
      style={[
        StyleSheet.absoluteFill,
        { alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.background },
          backdrop,
        ]}
      />
      <Animated.View style={[{ width: WIDTH, height: HEIGHT }, word]}>
        <Letter d={LETTER_C} color={theme.foreground} />
        {LETTERS.map((d, n) => (
          <Animated.View key={d} style={[StyleSheet.absoluteFill, letters[n]]}>
            <Letter d={d} color={theme.foreground} />
          </Animated.View>
        ))}
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: 2 * RADIUS * UNIT,
              height: 2 * RADIUS * UNIT,
              borderRadius: RADIUS * UNIT,
            },
            dot,
          ]}
        />
      </Animated.View>
      {/* Under the mark without moving it. */}
      {slow && end === null && (
        <T
          color={theme.muted}
          style={{
            position: 'absolute',
            bottom: '22%',
            left: 24,
            right: 24,
            textAlign: 'center',
          }}
        >
          {NO_ANSWER_NOTES[why]}
        </T>
      )}
    </View>
  )
}
