import {
  FEEDBACK_TAB,
  pulledTo,
  pullOpens,
  pullSpeed,
  TAB_SPRING,
} from '@capi/shared/feedback-tab'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Keyboard } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import {
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { keepSawFeedbackTab, sawFeedbackTab } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import {
  ASIDE_MS,
  getReady,
  onStepAside,
  standDown,
  tellAbout,
} from './page-picture'

/** Moving less than this is a tap. */
const TAP = 5

/**
 * What the testers' tab does (#1845): touched, it stretches then opens « Un
 * retour » about the page at `path`; pulled, it follows the finger and opens
 * once let go. `open`: how stretched it is; `aside`: 1 once out of the
 * screen, which then has its picture taken.
 */
export function useTelling(path: string) {
  const still = useReducedMotion()
  const open = useSharedValue(0)
  const aside = useSharedValue(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useShownOnce(open, timer)
  useEffect(() => {
    onStepAside(() => {
      aside.value = withTiming(1, { duration: ASIDE_MS })
      open.value = withTiming(0, { duration: ASIDE_MS })
    })
    return () => onStepAside(() => undefined)
  }, [aside, open])
  // Back from « Un retour », it comes out of the edge again.
  useEffect(() => {
    if (path !== '/retour') aside.value = withSpring(0, TAB_SPRING.close)
  }, [path, aside])

  const tell = useCallback(() => {
    clearTimeout(timer.current)
    haptic.open()
    Keyboard.dismiss()
    void tellAbout(path)
  }, [path])
  const touched = () => {
    clearTimeout(timer.current)
    getReady()
    open.value = withSpring(1, TAB_SPRING.open)
    timer.current = setTimeout(tell, still ? 0 : FEEDBACK_TAB.opensAfter)
  }
  return { open, aside, touched, pulling: usePulling(open, tell) }
}

/** The first time on this phone, it stretches by itself to be seen. */
function useShownOnce(
  open: SharedValue<number>,
  timer: { current: ReturnType<typeof setTimeout> | undefined },
) {
  useEffect(() => {
    if (!sawFeedbackTab()) {
      const { after, during } = FEEDBACK_TAB.shows
      timer.current = setTimeout(() => {
        keepSawFeedbackTab()
        open.value = withSpring(1, TAB_SPRING.open)
        timer.current = setTimeout(() => {
          open.value = withSpring(0, TAB_SPRING.close)
        }, during)
      }, after)
    }
    return () => clearTimeout(timer.current)
  }, [open, timer])
}

/** A tick once pulled enough: the amounts are covered, letting go opens. */
function reach(far: boolean) {
  haptic.choice()
  if (far) getReady()
  else standDown()
}

/** The finger holds the drop's tip, on the drawing thread. */
function usePulling(open: SharedValue<number>, tell: () => void) {
  const from = useSharedValue(0)
  const start = useSharedValue(0)
  const far = useSharedValue(false)
  return useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-TAP, TAP])
        .onBegin(() => {
          open.value = withSpring(FEEDBACK_TAB.held, TAB_SPRING.open)
        })
        .onStart(({ translationX }) => {
          from.value = open.value
          start.value = translationX
          far.value = false
        })
        .onUpdate(({ translationX }) => {
          open.value = pulledTo(from.value, start.value - translationX)
          const enough = pullOpens(open.value, 0)
          if (enough === far.value) return
          far.value = enough
          scheduleOnRN(reach, enough)
        })
        .onFinalize(({ velocityX }, pulled) => {
          if (pulled && pullOpens(open.value, -velocityX)) {
            scheduleOnRN(tell)
            return
          }
          open.value = withSpring(0, {
            ...TAB_SPRING.close,
            velocity: pulled ? pullSpeed(-velocityX) : 0,
          })
          if (pulled && far.value) scheduleOnRN(standDown)
        }),
    [open, from, start, far, tell],
  )
}
