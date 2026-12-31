/**
 * The testers' tab (#1845, the owner's « Goutte bleue », 2026-12-31): a drop
 * of Capi's blue flowing out of the screen's right edge, which stretches into
 * « Un retour » when touched. The web and the phone app draw the same one from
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
  /** It is seen stretching this long before « Un retour » opens. */
  opensAfter: 220,
  /** The first time on a device, it stretches by itself to be seen. */
  shows: { after: 1200, during: 2200 },
} as const

/** The spring it stretches with, and the calmer one it goes back with. */
export const TAB_SPRING = {
  open: { mass: 1, stiffness: 230, damping: 21 },
  close: { mass: 1, stiffness: 300, damping: 32 },
} as const

const ASLEEP = { width: 20, half: 19, flow: 8 }
const OPEN = { width: 134, half: 24, flow: 15 }

const mix = (from: number, to: number, share: number) => {
  'worklet'
  return from + (to - from) * share
}
const clamp = (share: number) => {
  'worklet'
  return Math.max(0, Math.min(1, share))
}

/**
 * The outline: two soft hollows where the blue leaves the edge (`flow`), then
 * the drop, `width` long and twice `half` high.
 */
function outline(width: number, half: number, flow: number): string {
  'worklet'
  const round = Math.min(width - flow * 0.55, half)
  const bend = round * 0.42
  return [
    `M1 ${-half - flow * 1.5}`,
    `C1 ${-half - flow * 0.4} ${-flow * 0.35} ${-half} ${-flow * 1.15} ${-half}`,
    `L${-width + round} ${-half}`,
    `C${-width + bend} ${-half} ${-width} ${-half + bend} ${-width} ${-half + round}`,
    `L${-width} ${half - round}`,
    `C${-width} ${half - bend} ${-width + bend} ${half} ${-width + round} ${half}`,
    `L${-flow * 1.15} ${half}`,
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
  return {
    path: outline(
      width,
      mix(ASLEEP.half, OPEN.half, share),
      mix(ASLEEP.flow, OPEN.flow, share),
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
