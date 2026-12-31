/**
 * The testers' tab (#1845, the owner's « Goutte bleue », 2026-12-31): a drop
 * of Capi's blue flowing out of the screen's right edge, which stretches into
 * « Un retour » when touched or pulled. The web and the phone app draw the same one from
 * here. The drawing functions are worklets: the app reads them on its drawing
 * thread. The origin is on the edge, at the drop's middle: x grows negative
 * towards the page.
 */

export const FEEDBACK_TAB = {
  /** What it does, for a screen reader. */
  name: 'Faire un retour',
  label: 'Un retour',
  /** Its middle, as a share of the screen's height. */
  top: 0.46,
  /**
   * What takes the finger, asleep then stretched: hardly wider than the drop,
   * or it would take the keys beside it. The screen's edge stops the finger.
   */
  touch: { width: 24, height: 72, open: 150 },
  icon: 22,
  text: 16,
  /** Touched, it is seen stretching this long before « Un retour » opens. */
  opensAfter: 180,
  /** Under a finger that has not moved yet, it swells by this much. */
  held: 0.16,
  /** The first time on a device, it stretches by itself to be seen. */
  shows: { after: 1200, during: 2200 },
} as const

/** Pulled by the finger: past half its length, or thrown, it opens. */
const PULL = {
  opens: 0.5,
  /** Points a second. */
  thrown: 450,
  /** The least it has moved for a throw to count, never a shaky tap. */
  least: 0.1,
  /** The furthest it stretches past its length, however far the finger. */
  past: 64,
}

/** The spring it stretches with, and the calmer one it goes back with. */
export const TAB_SPRING = {
  open: { mass: 1, stiffness: 230, damping: 21 },
  close: { mass: 1, stiffness: 300, damping: 32 },
} as const

/** How much thinner each point past its length makes it. */
const WAIST = 0.16

const ASLEEP = { width: 20, half: 19, flow: 8 }
const OPEN = { width: 134, half: 24, flow: 15 }

/** What a finger covers from asleep to whole. */
const LENGTH = OPEN.width - ASLEEP.width

const mix = (from: number, to: number, share: number) => {
  'worklet'
  return from + (to - from) * share
}
const clamp = (share: number) => {
  'worklet'
  return Math.max(0, Math.min(1, share))
}

/**
 * How far a finger that has gone `travel` points towards the page stretches
 * the drop, held where it stood at `from`: with the finger up to its length,
 * then less and less.
 */
export function pulledTo(from: number, travel: number): number {
  'worklet'
  const open = from + travel / LENGTH
  if (open <= 1) return Math.max(0, open)
  const past = (open - 1) * LENGTH
  return 1 + (past * PULL.past) / (past + 2 * PULL.past) / LENGTH
}

/** Let go there, at `speed` points a second towards the page: does it open? */
export function pullOpens(open: number, speed: number): boolean {
  'worklet'
  if (speed < -PULL.thrown) return false
  return open >= PULL.opens || (speed > PULL.thrown && open > PULL.least)
}

/** The finger's speed as the spring's, which takes over from it. */
export function pullSpeed(speed: number): number {
  'worklet'
  return speed / LENGTH
}

/**
 * The outline: two soft hollows where the blue leaves the edge (`flow`), then
 * the drop, `width` long and twice `half` high; pulled past its length, it
 * thins in the middle by `waist`.
 */
function outline({ width, half, flow }: typeof ASLEEP, waist: number): string {
  'worklet'
  const round = Math.min(width - flow * 0.55, half)
  const bend = round * 0.42
  const foot = -flow * 1.15
  const tip = -width + round
  const third = (foot - tip) / 3
  const thin = half - waist
  return [
    `M1 ${-half - flow * 1.5}`,
    `C1 ${-half - flow * 0.4} ${-flow * 0.35} ${-half} ${foot} ${-half}`,
    `C${foot - third} ${-thin} ${tip + third} ${-thin} ${tip} ${-half}`,
    `C${-width + bend} ${-half} ${-width} ${-half + bend} ${-width} ${-half + round}`,
    `L${-width} ${half - round}`,
    `C${-width} ${half - bend} ${-width + bend} ${half} ${-width + round} ${half}`,
    `C${tip + third} ${thin} ${foot - third} ${thin} ${foot} ${half}`,
    `C${-flow * 0.35} ${half} 1 ${half + flow * 0.4} 1 ${half + flow * 1.5}Z`,
  ].join('')
}

/** Everything that moves, at one moment. */
export interface TabScene {
  path: string
  /** The icon's middle, and its scale. */
  icon: { x: number; scale: number }
  /** Where the words start, and how much they are seen. */
  label: { x: number; opacity: number }
}

/**
 * The tab stretched by `open`: 0 asleep, 1 whole. The spring goes a little
 * past 1, and only the length follows it there.
 */
export function tabScene(open: number): TabScene {
  'worklet'
  const share = clamp(open)
  const width = mix(ASLEEP.width, OPEN.width, Math.max(0, open))
  const past = Math.max(0, open - 1) * LENGTH
  return {
    path: outline(
      {
        width,
        half: mix(ASLEEP.half, OPEN.half, share),
        flow: mix(ASLEEP.flow, OPEN.flow, share),
      },
      past * WAIST,
    ),
    icon: {
      // Ahead of the words, which it would else run over on its way.
      x: mix(-8.9, -width + 23.5, clamp(open / 0.55)),
      scale: mix(0.6, 0.95, share),
    },
    label: { x: -width + 44, opacity: clamp((open - 0.35) / 0.5) },
  }
}

/** Where a spring stands: its value, and how fast it goes. */
export interface SpringState {
  at: number
  speed: number
}

const STILL = { at: 0.002, speed: 0.02 }
const STEPS = 4

/** The spring `seconds` later, for a browser, which has none of its own. */
export function springAfter(
  { at, speed }: SpringState,
  to: number,
  seconds: number,
): SpringState {
  const { stiffness, damping, mass } = to ? TAB_SPRING.open : TAB_SPRING.close
  const step = seconds / STEPS
  for (let left = STEPS; left > 0; left -= 1) {
    speed += (((to - at) * stiffness - speed * damping) / mass) * step
    at += speed * step
  }
  return Math.abs(to - at) < STILL.at && Math.abs(speed) < STILL.speed
    ? { at: to, speed: 0 }
    : { at, speed }
}
