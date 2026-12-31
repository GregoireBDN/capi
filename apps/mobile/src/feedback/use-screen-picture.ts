import { LEAVE_CURVE, leaveMs } from '@capi/shared/feedback-leave'
import { useCallback, useRef, useState } from 'react'
import { useWindowDimensions } from 'react-native'
import type { ViewInstance } from 'react-native'
import {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'
import type { Place } from '#/lib/opening'
import { placeOf } from '#/ui/place-of'
import type { Leaving } from '#/ui/Sheet'

/** The covered picture comes over the screen it shows, covered as well. */
const VEIL_MS = 50
/** On the way back, that screen has its amounts again. */
const UNVEIL_MS = 130
const SHRINK = {
  duration: 480,
  easing: Easing.bezier(0.32, 0.72, 0, 1),
}
const GROW = { duration: 380, easing: Easing.bezier(0.32, 0.72, 0, 1) }
/** Under the finger, the moving one takes over from the one in its place. */
const TAKEN_MS = 80
const THROWN = Easing.bezier(...LEAVE_CURVE)
/** The place shows its own picture before the moving one goes. */
const LANDED_MS = 60
/** The picture's corners once in its place. */
export const PICTURE_CORNER = 22

interface Moments {
  /** Nothing moves: no picture, or reduced motion. */
  still: boolean
  /** 0 the whole screen, 1 the picture in its place. */
  at: SharedValue<number>
  /** The moving picture is seen; the page's ground is there. */
  veil: SharedValue<number>
  ground: SharedValue<number>
  /** Where the picture's place is. */
  target: SharedValue<Place>
}

/** Where the moving picture goes, on the drawing thread. */
function useWays(
  { still, at, veil, ground }: Moments,
  {
    aim,
    setLanded,
  }: { aim: () => Promise<void>; setLanded: (is: boolean) => void },
) {
  /** Into its place, from wherever it is; a finger may take it on the way. */
  const settle = useCallback(
    (timing: typeof SHRINK) => {
      'worklet'
      at.value = withTiming(1, timing, (there) => {
        if (!there) return
        scheduleOnRN(setLanded, true)
        veil.value = withDelay(LANDED_MS, withTiming(0, { duration: 0 }))
      })
    },
    [at, veil, setLanded],
  )

  /** The finger takes it: it is the moving one again. */
  const lift = useCallback(() => {
    'worklet'
    if (still) return
    scheduleOnRN(aim)
    veil.value = withTiming(1, { duration: TAKEN_MS }, (there) => {
      if (there) scheduleOnRN(setLanded, false)
    })
  }, [still, veil, aim, setLanded])

  /** The whole way to the screen, then `leave`. */
  const goBack = useCallback(
    (timing: typeof GROW, leave: () => void) => {
      'worklet'
      at.value = withTiming(0, timing, (there) => {
        if (!there) return
        if (still) return scheduleOnRN(leave)
        ground.value = 0
        veil.value = withTiming(0, { duration: UNVEIL_MS }, () => {
          scheduleOnRN(leave)
        })
      })
    },
    [still, at, ground, veil],
  )

  /** Let go by a finger on its way out. */
  const thrown = useCallback(
    (speed: number, length: number, leave: () => void) => {
      'worklet'
      const duration = leaveMs(1 - at.value, length, speed)
      goBack({ duration, easing: THROWN }, leave)
    },
    [at, goBack],
  )
  return { settle, lift, goBack, thrown }
}

/** The moving picture, the page's ground, and what is around the picture. */
function useStyles({ still, at, veil, ground, target }: Moments) {
  const { width } = useWindowDimensions()
  const moving = useAnimatedStyle(() => {
    const { x, y, width: small } = target.value
    const scale = interpolate(at.value, [0, 1], [1, small / width])
    return {
      opacity: veil.value,
      borderRadius: (at.value * PICTURE_CORNER) / scale,
      transformOrigin: 'top left',
      transform: [
        { translateX: at.value * x },
        { translateY: at.value * y },
        { scale },
      ],
    }
  })
  const backdrop = useAnimatedStyle(() => ({
    opacity: still ? at.value : ground.value,
  }))
  const around = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, [0.4, 1], [0, 1], 'clamp'),
  }))
  return { moving, backdrop, around }
}

/**
 * « Un retour » opens as the screen shrinks into the picture it will send,
 * and closes as that picture grows back into the screen (the owner's « Page
 * entière », 2026-12-31), as on the web; between the two under a finger that
 * leaves (`use-leave-pull.ts`). Without a picture, or with reduced motion,
 * the page is simply there, and fades under that finger.
 */
export function useScreenPicture(uri: string | null) {
  const { width, height } = useWindowDimensions()
  const still = useReducedMotion() || !uri
  const place = useRef<ViewInstance>(null)
  const begun = useRef(still)
  const [landed, setLanded] = useState(still)
  const at = useSharedValue(still ? 1 : 0)
  const veil = useSharedValue(0)
  const ground = useSharedValue(still ? 1 : 0)
  const target = useSharedValue<Place>({ x: 0, y: 0, width, height })
  const moments = { still, at, veil, ground, target }

  const aim = useCallback(async () => {
    const found = await placeOf(place.current)
    if (found) target.value = found
  }, [target])
  const { settle, lift, goBack, thrown } = useWays(moments, { aim, setLanded })

  /** Once the moving picture is drawn, the first time only. */
  async function shrink() {
    if (begun.current) return
    begun.current = true
    await aim()
    veil.value = withTiming(1, { duration: VEIL_MS }, () => {
      ground.value = 1
      settle(SHRINK)
    })
  }

  /** Back to the screen, then `leave`. */
  async function grow(leave: () => void) {
    if (still) return leave()
    await aim()
    veil.value = 1
    setLanded(false)
    scheduleOnUI(goBack, GROW, leave)
  }

  return {
    place,
    landed,
    shrink: () => void shrink(),
    grow: ((leave) => void grow(leave)) as Leaving,
    pulled: { at, ground, target, lift, settle, thrown },
    styles: useStyles(moments),
  }
}

export type PulledPicture = ReturnType<typeof useScreenPicture>['pulled']
