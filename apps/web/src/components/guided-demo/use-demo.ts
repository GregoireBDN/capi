import { DEMO_STEPS } from '@capi/shared/guided-demo'
import {
  demoAfter,
  demoOpens,
  playDemoStep,
} from '@capi/shared/guided-demo-play'
import type { DemoDevice } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { useCallback, useEffect, useRef, useState } from 'react'
import { iris } from '#/lib/iris'

/** A touch on « Suivant » that soon after a step came is for the one before. */
const JUST_CAME_MS = 500

/**
 * The demo being played (#1913): the step shown and what is on its screen.
 * Each step opens the next one by itself once it was played (the owner,
 * 2027-01-01), the last one the end (`ended`); `next` passes it, and `open`
 * goes to any step, at any moment, its gesture played from its start.
 */
export function useDemo(device: DemoDevice) {
  const [{ turn, play, ended }, setDemo] = useState(() => ({
    turn: 0,
    play: demoOpens(0, device),
    ended: false,
  }))
  const open = useCallback(
    (step: number) =>
      setDemo((now) =>
        step >= DEMO_STEPS.length
          ? { ...now, ended: true }
          : {
              turn: now.turn + 1,
              play: demoOpens(Math.max(step, 0), device),
              ended: false,
            },
      ),
    [device],
  )
  const { step } = play
  const onward = useCallback(() => {
    if (step === DEMO_STEPS.length - 1) iris(() => open(step + 1))
    else open(step + 1)
  }, [step, open])
  const came = useRef(-Infinity)
  const next = () => {
    if (!ended && performance.now() - came.current > JUST_CAME_MS) onward()
  }
  useEffect(() => {
    if (ended) return
    const change = (to: (play: DemoPlay) => DemoPlay) =>
      setDemo((now) => ({ ...now, play: to(now.play) }))
    return playDemoStep(
      { step, device },
      {
        play: (beat) => change((now) => demoAfter(now, beat)),
        over: () => {
          came.current = performance.now()
          onward()
        },
      },
    )
  }, [step, turn, device, ended, onward])
  return { turn, play, ended, open, next }
}
