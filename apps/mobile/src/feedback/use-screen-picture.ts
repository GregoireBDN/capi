import { useRef, useState } from 'react'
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
import { scheduleOnRN } from 'react-native-worklets'
import { placeOf } from '#/ui/place-of'
import type { Leaving } from '#/ui/Sheet'

/** The covered picture comes over the screen it shows. */
const VEIL_MS = 130
const SHRINK = {
  duration: 480,
  easing: Easing.bezier(0.32, 0.72, 0, 1),
}
const GROW = { duration: 380, easing: Easing.bezier(0.32, 0.72, 0, 1) }
/** The place shows its own picture before the moving one goes. */
const LANDED_MS = 60
/** The picture's corners once in its place. */
export const PICTURE_CORNER = 22

/**
 * « Un retour » opens as the screen shrinks into the picture it will send,
 * and closes as that picture grows back into the screen (the owner's « Page
 * entière », 2026-12-31), as on the web. `at`: 0 the whole screen, 1 the
 * picture in its place. Without a picture, or with reduced motion, the page
 * is simply there.
 */
export function useScreenPicture(uri: string | null) {
  const { width } = useWindowDimensions()
  const still = useReducedMotion() || !uri
  const place = useRef<ViewInstance>(null)
  const begun = useRef(still)
  const [landed, setLanded] = useState(still)
  const at = useSharedValue(still ? 1 : 0)
  const veil = useSharedValue(0)
  const ground = useSharedValue(still ? 1 : 0)
  const target = useSharedValue({ x: 0, y: 0, width })

  async function aim() {
    const found = await placeOf(place.current)
    if (found) target.value = found
  }

  /** Once the moving picture is drawn, the first time only. */
  async function shrink() {
    if (begun.current) return
    begun.current = true
    await aim()
    veil.value = withTiming(1, { duration: VEIL_MS }, () => {
      ground.value = 1
      at.value = withTiming(1, SHRINK, () => {
        scheduleOnRN(setLanded, true)
        veil.value = withDelay(LANDED_MS, withTiming(0, { duration: 0 }))
      })
    })
  }

  /** Back to the screen, then `leave`. */
  async function grow(leave: () => void) {
    if (still) return leave()
    await aim()
    veil.value = 1
    setLanded(false)
    at.value = withTiming(0, GROW, () => {
      ground.value = 0
      veil.value = withTiming(0, { duration: VEIL_MS }, () => {
        scheduleOnRN(leave)
      })
    })
  }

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
  const backdrop = useAnimatedStyle(() => ({ opacity: ground.value }))
  const around = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, [0.4, 1], [0, 1], 'clamp'),
  }))
  return {
    place,
    landed,
    shrink: () => void shrink(),
    grow: ((leave) => void grow(leave)) as Leaving,
    styles: { moving, backdrop, around },
  }
}
