import { DEMO_STEPS } from '@capi/shared/guided-demo'
import {
  demoAfter,
  demoOpens,
  playDemoStep,
} from '@capi/shared/guided-demo-play'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { useEffect, useRef, useState } from 'react'

/** A phone shows a phone. */
export const DEVICE = 'phone'

/** A touch on « Suivant » that soon after a step came is for the one before. */
const JUST_CAME_MS = 500

/**
 * The demo being played (#1913), as on the web: the step shown and what is
 * on its screen. Each step opens the next one by itself once it was played
 * (the owner, 2027-01-01), the last one the end (`ended`); `next` passes it,
 * and `open` goes to any step, at any moment, its gesture played from its
 * start.
 */
export function useDemo() {
  const [{ turn, play, ended }, setDemo] = useState(() => ({
    turn: 0,
    play: demoOpens(0, DEVICE),
    ended: false,
  }))
  const open = (step: number) =>
    setDemo((now) =>
      step >= DEMO_STEPS.length
        ? { ...now, ended: true }
        : { turn: now.turn + 1, play: demoOpens(step, DEVICE), ended: false },
    )
  const { step } = play
  const came = useRef(-Infinity)
  const next = () => {
    if (performance.now() - came.current > JUST_CAME_MS) open(step + 1)
  }
  useEffect(() => {
    if (ended) return
    const change = (to: (play: DemoPlay) => DemoPlay) =>
      setDemo((now) => ({ ...now, play: to(now.play) }))
    return playDemoStep(
      { step, device: DEVICE },
      {
        play: (beat) => change((now) => demoAfter(now, beat)),
        over: () => {
          came.current = performance.now()
          open(step + 1)
        },
      },
    )
  }, [step, turn, ended])
  return { turn, play, ended, open, next }
}
