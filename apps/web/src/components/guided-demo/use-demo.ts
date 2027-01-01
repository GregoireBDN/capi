import { DEMO_STEPS } from '@capi/shared/guided-demo'
import {
  demoAfter,
  demoOpens,
  playDemoStep,
} from '@capi/shared/guided-demo-play'
import type { DemoDevice } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { useCallback, useEffect, useState } from 'react'

/**
 * The demo being played (#1913): the step shown, what is on its screen, and
 * `open` to go to any step, at any moment, its gesture played from its
 * start. Past the last step, `ended`.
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
  useEffect(() => {
    if (ended) return
    const change = (next: (play: DemoPlay) => DemoPlay) =>
      setDemo((now) => ({ ...now, play: next(now.play) }))
    return playDemoStep(
      { step, device },
      {
        play: (beat) => change((now) => demoAfter(now, beat)),
        over: () => change((now) => ({ ...now, over: true })),
      },
    )
  }, [step, turn, device, ended])
  return { turn, play, ended, open }
}
