import { useEffect } from 'react'
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'

const SPRING = { mass: 0.6, stiffness: 190, damping: 12 }
const SLOW = { duration: 1300, easing: Easing.bezier(0.16, 1, 0.3, 1) }

/** From 0 to 1 once shown: past it and back with a spring, or slowly. */
export function useArrival(
  delay: number,
  how: 'spring' | 'slow' = 'spring',
): SharedValue<number> {
  const still = useReducedMotion()
  const come = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    if (still) return
    come.value = withDelay(
      delay,
      how === 'spring' ? withSpring(1, SPRING) : withTiming(1, SLOW),
    )
  }, [come, delay, how, still])
  return come
}
