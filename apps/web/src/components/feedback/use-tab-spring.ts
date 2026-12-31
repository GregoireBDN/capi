import { useCallback, useEffect, useMemo, useRef } from 'react'
import { springAfter } from '@capi/shared/feedback-tab'
import type { SpringState } from '@capi/shared/feedback-tab'
import { prefersReducedMotion } from '#/lib/reduced-motion'

/** A slow frame moves the spring no further than this. */
const LONGEST_FRAME_S = 0.032

export interface TabSpring {
  /** Goes there from wherever it stands, at `speed` when a finger threw it. */
  go: (to: number, speed?: number) => void
  /** Stands there at once: under the finger. */
  hold: (at: number) => void
  at: () => number
}

/**
 * Plays the tab's spring. `draw` puts one moment on the drawing. With reduced
 * motion, the ends only; the finger is followed all the same.
 */
export function useTabSpring(draw: (open: number) => void): TabSpring {
  const state = useRef<SpringState>({ at: 0, speed: 0 })
  const target = useRef(0)
  const frame = useRef(0)

  const hold = useCallback(
    (at: number) => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      state.current = { at, speed: 0 }
      draw(at)
    },
    [draw],
  )
  const go = useCallback(
    (to: number, speed?: number) => {
      target.current = to
      if (prefersReducedMotion()) return hold(to)
      if (speed !== undefined) state.current.speed = speed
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
    [draw, hold],
  )
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    },
    [],
  )
  return useMemo(() => ({ go, hold, at: () => state.current.at }), [go, hold])
}
