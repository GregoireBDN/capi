import { useCallback, useEffect, useRef } from 'react'
import { springAfter } from '@capi/shared/feedback-tab'
import type { SpringState } from '@capi/shared/feedback-tab'
import { prefersReducedMotion } from '#/lib/reduced-motion'

/** A slow frame moves the spring no further than this. */
const LONGEST_FRAME_S = 0.032

/**
 * Plays the tab's spring: `go(1)` stretches it, `go(0)` lets it back, from
 * wherever it stands. `draw` puts one moment on the drawing. With reduced
 * motion, the two ends only.
 */
export function useTabSpring(draw: (open: number) => void) {
  const state = useRef<SpringState>({ at: 0, speed: 0 })
  const target = useRef<0 | 1>(0)
  const frame = useRef(0)

  const go = useCallback(
    (to: 0 | 1) => {
      target.current = to
      if (prefersReducedMotion()) {
        state.current = { at: to, speed: 0 }
        draw(to)
        return
      }
      if (frame.current) return
      let last: number | null = null
      frame.current = requestAnimationFrame(function next(now) {
        const seconds = Math.min((now - (last ?? now)) / 1000, LONGEST_FRAME_S)
        last = now
        state.current = springAfter(state.current, target.current, seconds)
        draw(state.current.at)
        frame.current =
          state.current.at === target.current && state.current.speed === 0
            ? 0
            : requestAnimationFrame(next)
      })
    },
    [draw],
  )
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    },
    [],
  )
  return { go, isOpen: () => state.current.at > 0.9 }
}
