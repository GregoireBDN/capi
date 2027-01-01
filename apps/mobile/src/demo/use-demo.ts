import { DEMO_STEPS } from '@capi/shared/guided-demo'
import {
  demoAfter,
  demoOpens,
  playDemoStep,
} from '@capi/shared/guided-demo-play'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { useEffect, useState } from 'react'

/** A phone shows a phone. */
export const DEVICE = 'phone'

/**
 * The demo being played (#1913), as on the web: the step shown, what is on
 * its screen, and `open` to go to any step, at any moment, its gesture
 * played from its start. Past the last step, `ended`.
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
  useEffect(() => {
    if (ended) return
    const change = (next: (play: DemoPlay) => DemoPlay) =>
      setDemo((now) => ({ ...now, play: next(now.play) }))
    return playDemoStep(
      { step, device: DEVICE },
      {
        play: (beat) => change((now) => demoAfter(now, beat)),
        over: () => change((now) => ({ ...now, over: true })),
      },
    )
  }, [step, turn, ended])
  return { turn, play, ended, open }
}
