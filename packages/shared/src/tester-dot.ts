import { DOT_ON_I, DOT_RADIUS } from './brand'

/**
 * What the dot of Capi's « i » plays while a tester reads what is counted
 * (#1693, the owner's « Le point de Capi », 2026-12-29), one act a screen:
 * it lands on the name; it is stopped by a step, which then goes down; it
 * covers an amount and becomes a lock; it touches the testers' tab on a small
 * phone, and thanks for what was sent (#1845). The web and the phone app draw
 * the same moment from here. Every function is a worklet: the app reads them
 * on its drawing thread.
 */

/** The room the scene is thought in; the apps scale it to theirs. */
export const DOT_ROOM = { width: 390, height: 400 }

/** Capi's name in that room: the font's origin, and its size. */
export const NAME_AT = { x: 47, y: 268, scale: 0.19 }

/** The amount in the third act: made up, as everywhere in a sample. */
export const HIDDEN_AMOUNT = { text: '1\u00a0284\u00a0€', size: 132, foot: 238 }

/** The padlock, in the open dot. */
export const PADLOCK = {
  body: { x: 156, y: 185, width: 78, height: 60, radius: 15 },
  shackle: 'M171 185v-20a24 24 0 0 1 48 0v20',
  stroke: 11,
}

/**
 * The small phone of the fourth act: its outline, the pale lines of its page,
 * and where the testers' tab (`feedback-tab.ts`) hangs on its right edge.
 */
export const PHONE = {
  x: 95,
  y: 18,
  width: 200,
  height: 364,
  radius: 40,
  stroke: 9,
  lines: [
    { y: 62, width: 58, height: 11 },
    { y: 86, width: 104, height: 26 },
    { y: 150, width: 116, height: 13 },
    { y: 186, width: 88, height: 13 },
    { y: 222, width: 108, height: 13 },
    { y: 258, width: 72, height: 13 },
    { y: 294, width: 96, height: 13 },
  ],
  linesAt: 121,
  tab: { x: 293, y: 168, scale: 1.15 },
} as const

/** What rises in that phone once the tab is touched: made-up words. */
export const PHONE_SHEET = {
  height: 158,
  radius: 24,
  pad: 16,
  picture: { width: 46, height: 66, radius: 9 },
  text: ['La barre ne', 'bouge pas'],
  textSize: 16,
  key: { label: 'Envoyer', height: 36, size: 15 },
} as const

/** « C'est envoyé », in the dot once it has grown. */
export const THANKS = { path: 'M168 201l18 18 37-40', stroke: 12 }

/** The way the dot rolls on: its line, a step up every so often. */
export const WAY = { stroke: 9, from: -20, to: 410, fade: 110 }
const GROUND = 290
const STEP_UP = 85
const FIRST_STEP = 215
const NEXT_STEP = 260

/** Everything that moves, at one moment. */
export interface DotScene {
  /** The dot's middle, its radius, and how it is squashed. */
  x: number
  y: number
  r: number
  sx: number
  sy: number
  /** The first step of the way: 0 up, 1 level with the ground. */
  low: number
  /** How far the way has gone by under the dot. */
  gone: number
  /** What is seen, 0 to 1. */
  name: number
  way: number
  amount: number
  lock: number
  /** The padlock's shackle: 0 open, 1 closed. */
  shut: number
  /** The small phone, and « envoyé » in the dot. */
  phone: number
  sent: number
  /** The testers' tab: 0 asleep, 1 stretched, a little more in between. */
  tab: number
  /** The panel in the small phone: 0 below it, 1 up. */
  sheet: number
}

type Ease = 'line' | 'in' | 'out' | 'both' | 'spring'

interface Move extends Partial<DotScene> {
  ms: number
  ease?: Ease
  /** How high it jumps over the straight way. */
  arc?: number
}

/** A part that comes or goes beside the dot's own moves. */
interface Fade {
  part:
    | 'name'
    | 'way'
    | 'amount'
    | 'lock'
    | 'shut'
    | 'phone'
    | 'sent'
    | 'tab'
    | 'sheet'
  at: number
  ms: number
  to: 0 | 1
  ease?: Ease
}

interface Act {
  moves: readonly Move[]
  /** The moves from here on are played again and again. */
  again?: number
  fades: readonly Fade[]
  /** The moment shown when animations are reduced. */
  still: number
}

const LAND: readonly Move[] = [
  { ms: 70, sx: 1.28, sy: 0.74 },
  { ms: 190, sx: 1, sy: 1 },
]
const ON_NAME = {
  x: NAME_AT.x + DOT_ON_I.x * NAME_AT.scale,
  y: NAME_AT.y + DOT_ON_I.y * NAME_AT.scale,
  r: DOT_RADIUS * NAME_AT.scale,
}
const ROLLING = 22
const ON_GROUND = GROUND - WAY.stroke / 2 - ROLLING
/** Against the step: the dot touches its line. */
const STOPPED = FIRST_STEP - WAY.stroke / 2 - ROLLING

export const FIRST_SCENE: DotScene = {
  ...ON_NAME,
  y: -420,
  sx: 1,
  sy: 1,
  low: 0,
  gone: 0,
  name: 0,
  way: 0,
  amount: 0,
  lock: 0,
  shut: 0,
  phone: 0,
  sent: 0,
  tab: 0,
  sheet: 0,
}

const NAME_ACT: Act = {
  moves: [
    { ms: 300 },
    { ms: 560, ...ON_NAME, ease: 'in' },
    ...LAND,
    { ms: 380, ease: 'line', arc: 34 },
    ...LAND,
    { ms: 240, ease: 'line', arc: 11 },
    // It hops now and then while the friend reads.
    { ms: 2200 },
    { ms: 130, sx: 1.15, sy: 0.82 },
    { ms: 460, sx: 1, sy: 1, ease: 'line', arc: 46 },
    ...LAND,
  ],
  again: 8,
  fades: [{ part: 'name', at: 0, ms: 500, to: 1 }],
  still: 4000,
}

const STEP_ACT: Act = {
  moves: [
    {
      ms: 620,
      x: 70,
      y: ON_GROUND,
      r: ROLLING,
      sx: 1,
      sy: 1,
      low: 0,
      gone: 0,
      ease: 'both',
      arc: 90,
    },
    ...LAND,
    // Twice against the step.
    { ms: 250 },
    { ms: 520, x: STOPPED, ease: 'in' },
    { ms: 70, sx: 0.72, sy: 1.2, x: STOPPED + 4 },
    { ms: 420, sx: 1, sy: 1, x: 120, arc: 26 },
    { ms: 260 },
    { ms: 420, x: STOPPED, ease: 'in' },
    { ms: 70, sx: 0.7, sy: 1.24, x: STOPPED + 4 },
    { ms: 380, sx: 1, sy: 1, x: 138, arc: 20 },
    { ms: 500 },
    // The step goes down, the dot goes on, and the next step comes.
    { ms: 520, low: 1, ease: 'both' },
    { ms: 180 },
    { ms: 700, x: 300, ease: 'both' },
    { ms: 300, ease: 'line', arc: 24 },
    ...LAND,
    { ms: 350 },
    { ms: 900, x: 70, gone: NEXT_STEP, ease: 'both' },
    { ms: 300 },
  ],
  again: 3,
  fades: [
    { part: 'name', at: 0, ms: 300, to: 0 },
    { part: 'way', at: 0, ms: 500, to: 1 },
  ],
  still: 1650,
}

const LOCK_ACT: Act = {
  moves: [
    { ms: 500, x: 195, y: 70, r: ROLLING, sx: 1, sy: 1, ease: 'both' },
    { ms: 650 },
    // It draws back, then falls on the amount and grows over it.
    { ms: 200, y: 52, ease: 'both' },
    { ms: 300, y: 192, ease: 'in' },
    { ms: 300, r: 128, sx: 1.06, sy: 0.95 },
    { ms: 260, r: 120, sx: 1, sy: 1 },
    { ms: 540 },
    // The padlock snaps shut.
    { ms: 110, sx: 1.04, sy: 0.96 },
    { ms: 260, sx: 1, sy: 1 },
  ],
  fades: [
    { part: 'way', at: 0, ms: 300, to: 0 },
    { part: 'name', at: 0, ms: 200, to: 0 },
    { part: 'amount', at: 0, ms: 450, to: 1 },
    { part: 'amount', at: 1650, ms: 300, to: 0 },
    { part: 'lock', at: 2210, ms: 260, to: 1 },
    { part: 'shut', at: 2560, ms: 160, to: 1 },
  ],
  still: 4000,
}

const FINGER = 16
/** Where the dot waits, in the small phone's page. */
const WAITING = { x: 150, y: 252, r: FINGER }

const TAB_ACT: Act = {
  moves: [
    { ms: 620, ...WAITING, sx: 1, sy: 1, ease: 'both' },
    // It touches the tab, which stretches and sends it off.
    { ms: 500 },
    { ms: 340, x: 252, y: PHONE.tab.y, ease: 'in', arc: 26 },
    { ms: 80, sx: 0.72, sy: 1.2, x: 256 },
    { ms: 440, sx: 1, sy: 1, x: 152, y: 106, arc: 26 },
    { ms: 3100 },
    // What was written is gone: it says thank you.
    { ms: 340, x: 195, y: 200, ease: 'in' },
    { ms: 260, r: 66, sx: 1.06, sy: 0.95 },
    { ms: 200, r: 60, sx: 1, sy: 1 },
    { ms: 1500 },
    { ms: 460, ...WAITING, ease: 'both' },
  ],
  again: 1,
  fades: [
    { part: 'lock', at: 0, ms: 160, to: 0 },
    { part: 'amount', at: 0, ms: 160, to: 0 },
    { part: 'way', at: 0, ms: 200, to: 0 },
    { part: 'name', at: 0, ms: 200, to: 0 },
    { part: 'phone', at: 220, ms: 450, to: 1 },
    { part: 'tab', at: 1490, ms: 420, to: 1, ease: 'spring' },
    { part: 'tab', at: 2780, ms: 260, to: 0 },
    { part: 'sheet', at: 2860, ms: 480, to: 1 },
    { part: 'sheet', at: 4700, ms: 320, to: 0, ease: 'both' },
    { part: 'sent', at: 5560, ms: 220, to: 1 },
    { part: 'sent', at: 7180, ms: 160, to: 0 },
  ],
  still: 2400,
}

const ACTS: readonly Act[] = [NAME_ACT, STEP_ACT, LOCK_ACT, TAB_ACT]

const eased = (ease: Ease, u: number) => {
  'worklet'
  if (ease === 'line') return u
  if (ease === 'in') return u * u
  if (ease === 'out') return 1 - (1 - u) ** 3
  // A little past the end, then back.
  if (ease === 'spring') return 1 - 2.4 * (1 - u) ** 3 + 1.4 * (1 - u) ** 2
  return u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2
}

/** Where in the act's moves `ms` falls, once the loop is folded. */
const folded = (act: Act, ms: number) => {
  'worklet'
  let whole = 0
  let start = 0
  for (let index = 0; index < act.moves.length; index += 1) {
    if (index === act.again) start = whole
    whole += act.moves[index].ms
  }
  if (act.again === undefined || ms < whole) return ms
  return start + ((ms - start) % (whole - start))
}

/** `scene` after `move` has gone `ms` of its way, changed in place. */
const moved = (scene: DotScene, move: Move, ms: number) => {
  'worklet'
  const u = Math.min(1, ms / move.ms)
  const share = eased(move.ease ?? 'out', u)
  const keys = ['x', 'y', 'r', 'sx', 'sy', 'low', 'gone'] as const
  for (const key of keys) {
    const to = move[key]
    if (to !== undefined) scene[key] += (to - scene[key]) * share
  }
  // The jump is over at the end of the move: nothing is left of it.
  if (move.arc && u < 1) scene.y -= move.arc * 4 * u * (1 - u)
}

/**
 * The scene `ms` after the act began, from how the one before was left. A
 * loop starts again from the same figures it ends on, `gone` excepted: the
 * way is then the same way, one step further.
 */
export function sceneAt(
  act: number,
  ms: number,
  from: DotScene = FIRST_SCENE,
): DotScene {
  'worklet'
  const played = ACTS[act]
  const scene = { ...from }
  const now = folded(played, ms)
  let left = now
  for (const move of played.moves) {
    if (left < 0) break
    moved(scene, move, left)
    left -= move.ms
  }
  for (const { part, at, ms: long, to, ease } of played.fades) {
    if (now <= at) continue
    const share = eased(ease ?? 'out', Math.min(1, (now - at) / long))
    scene[part] += (to - scene[part]) * share
  }
  return scene
}

/** The one picture of an act, for who asked for fewer animations. */
export function stillScene(act: number): DotScene {
  'worklet'
  return sceneAt(act, ACTS[act].still)
}

/** The line the dot rolls on, as a path: a step up every `NEXT_STEP`. */
export function wayPath({ low, gone }: { low: number; gone: number }): string {
  'worklet'
  const level = (step: number) => GROUND - STEP_UP * (step - low)
  let path = `M-600 ${GROUND}`
  for (let step = 1; step <= 3; step += 1) {
    const x = FIRST_STEP + NEXT_STEP * (step - 1) - gone
    path += `H${x}V${level(step)}`
  }
  return `${path}H1200`
}

/** How far a part sits from its place while it comes (under) or goes (over). */
export function drift(seen: number, leaving: boolean): number {
  'worklet'
  return (1 - seen) * (leaving ? -20 : 20)
}
