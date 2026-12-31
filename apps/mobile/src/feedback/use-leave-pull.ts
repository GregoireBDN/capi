import {
  LEAVE,
  leaveLength,
  leavePulled,
  leaves,
} from '@capi/shared/feedback-leave'
import type { LeaveWay } from '@capi/shared/feedback-leave'
import { useMemo } from 'react'
import { useWindowDimensions } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import { Easing, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { haptic } from '#/lib/haptics'
import type { PulledPicture } from './use-screen-picture'

const { takes } = LEAVE
const BACK = {
  duration: LEAVE.backMs,
  easing: Easing.bezier(0.32, 0.72, 0, 1),
}

/**
 * The finger leaves « Un retour » (the owner, 2026-12-31): pulled to the
 * right or down, the picture grows back into the screen with it. Let go
 * before a third of the way, it goes back to its place; so it does when
 * `asks`, as words were typed and leaving asks first. `down`: whether the
 * page itself does not scroll.
 */
export function useLeavePull(
  { at, ground, target, lift, settle, thrown }: PulledPicture,
  {
    asks,
    down,
    onLeave,
  }: { asks: boolean; down: boolean; onLeave: () => void },
) {
  const screen = useWindowDimensions()
  const from = useSharedValue(0)
  const length = useSharedValue(1)
  const far = useSharedValue(false)
  /** Let go on its way out: nothing takes it any more. */
  const gone = useSharedValue(false)
  /** Which of the two pulls holds it: each hears the other one end. */
  const held = useSharedValue<LeaveWay | null>(null)

  return useMemo(() => {
    const pull = (way: LeaveWay) => {
      const right = way === 'right'
      return Gesture.Pan()
        .maxPointers(1)
        .onStart(() => {
          // Not before the screen is a picture, nor once it is one no more.
          if (ground.value !== 1 || gone.value) return
          held.value = way
          length.value = leaveLength(way, target.value, screen)
          from.value = 1 - at.value
          far.value = false
          lift()
        })
        .onUpdate(({ translationX, translationY }) => {
          if (held.value !== way) return
          const travel = (right ? translationX : translationY) - takes
          const pulled = leavePulled(from.value, travel, length.value)
          at.value = 1 - pulled
          const enough = leaves(pulled, length.value)
          if (enough === far.value) return
          far.value = enough
          scheduleOnRN(haptic.choice)
        })
        .onFinalize(({ velocityX, velocityY }, whole) => {
          if (held.value !== way) return
          held.value = null
          const speed = right ? velocityX : velocityY
          const out = whole && leaves(1 - at.value, length.value, speed)
          if (!out || asks) settle(BACK)
          if (!out) return
          if (asks) return scheduleOnRN(onLeave)
          gone.value = true
          thrown(speed, length.value, onLeave)
        })
    }
    return Gesture.Race(
      pull('right').activeOffsetX(takes).failOffsetY([-takes, takes]),
      pull('down')
        .enabled(down)
        .activeOffsetY(takes)
        .failOffsetX([-takes, takes]),
    )
  }, [
    at,
    ground,
    target,
    lift,
    settle,
    thrown,
    asks,
    down,
    onLeave,
    screen,
    from,
    length,
    far,
    gone,
    held,
  ])
}
