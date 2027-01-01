import { DEMO_STEPS, FIRST_SCENE } from './guided-demo'
import type { DemoBeat, DemoDevice, DemoScene, DemoTarget } from './guided-demo'

/** How the guided demo (#1913) plays its steps, and what holds its gestures. */

/** Where the demo is, and what its finger does. */
export interface DemoPlay {
  step: number
  scene: DemoScene
  /** Where the finger goes, how long it takes; null: where it was. */
  glide: { to: DemoTarget; ms: number; steady: boolean } | null
  down: boolean
  /** How many touches so far: each one draws its ring. */
  touches: number
  /** The gesture is over: « Suivant » calls. */
  over: boolean
}

/** A step as it opens, before its first beat. */
export const demoOpens = (step: number, device: DemoDevice): DemoPlay => ({
  step,
  scene: { ...FIRST_SCENE, ...DEMO_STEPS[step].first(device) },
  glide: null,
  down: false,
  touches: 0,
  over: false,
})

/** The demo once `beat` is played. */
export function demoAfter(play: DemoPlay, beat: DemoBeat): DemoPlay {
  const { to, ms, steady = false, press, set } = beat
  return {
    ...play,
    scene: set ? { ...play.scene, ...set } : play.scene,
    glide: to ? { to, ms, steady } : play.glide,
    down: press ?? play.down,
    touches: play.touches + (press ? 1 : 0),
  }
}

interface Clock {
  setTimeout: (run: () => void, ms: number) => unknown
  clearTimeout: (timer: never) => void
}

/**
 * Plays a step's beats one after the other on `clock` (the window): `play`
 * is given each of them, `over` is called after the last. The function
 * returned stops it, at any moment.
 */
export function playDemoStep(
  { step, device }: { step: number; device: DemoDevice },
  { play, over }: { play: (beat: DemoBeat) => void; over: () => void },
  clock: Clock = globalThis as unknown as Clock,
): () => void {
  const beats = DEMO_STEPS[step].beats(device)
  let timer: unknown
  const from = (at: number) => {
    const beat = beats.at(at)
    if (at >= beats.length || !beat) return over()
    play(beat)
    timer = clock.setTimeout(() => from(at + 1), beat.ms)
  }
  from(0)
  return () => clock.clearTimeout(timer as never)
}

/** The finger and the mouse, in a room of 24 by 24, and their tips. */
export const DEMO_HAND = {
  path: 'M7 15V4.2a2.1 2.1 0 0 1 4.2 0V9a2 2 0 0 1 3.9-.1v.9a2 2 0 0 1 3.8.5v.7a1.9 1.9 0 0 1 3.6.9V15a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.5A2 2 0 0 1 5.7 14.3z',
  folds: 'M11.2 9v2.6M15.1 9.8v2M18.9 11v1.6',
  size: 54,
  tip: { x: 18, y: 5 },
  fill: '#ffffff',
  edge: '#14161c',
} as const
export const DEMO_ARROW = {
  path: 'M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z',
  size: 56,
  tip: { x: 9, y: 9 },
  fill: '#14161c',
  edge: '#ffffff',
} as const
