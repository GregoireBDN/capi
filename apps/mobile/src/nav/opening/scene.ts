/**
 * The opening, as a function of time (#1350): where the dot is, which
 * letters are out, how far the word has slid. Plain numbers in the word's
 * units, so the same rule is tested here and drawn by `Opening`.
 *
 * While Capi waits, the dot bounces beside the C. Once the server answered
 * it finishes its bounce, then: a page → it hops on the a, on the p, and
 * settles on the i; no answer → it runs out of breath and greys.
 */

/** One bounce beside the C, floor to floor. */
export const BOUNCE_MS = 820
/** The part of a bounce spent squashed on the floor, at each end. */
const FLOOR = 0.07
const BOUNCE_HEIGHT = 210

/** The line the dot bounces on, and a letter's back (the dot's middle). */
const GROUND = -86
const BACK = -608
const START_X = 595
/** How far the « C. » alone is from the whole word's place. */
const SLIDE = 451.5
const SLIDE_MS = 1050

/** Where each hop lands, how high it goes, how long it takes. */
const HOPS = [
  { x: 700, y: BACK, top: -800, ms: 380 },
  { x: 1142, y: BACK, top: -830, ms: 340 },
  { x: 1471, y: -598, top: -850, ms: 340 },
]
/** The dot's rest on a letter before it leaves again. */
const REST_MS = 80
const SETTLE_MS = 440
const HOLD_MS = 220
export const LEAVE_MS = 480
/** The dot's own place over the i. */
const HOME = { x: 1471, y: -661 }
/** How far a letter comes from, and gives under the dot. */
const RISE = 150
const GIVE = 26
const GIVE_MS = 320

/** The last bounces, lower and lower. */
const BREATHS = [
  { height: 110, ms: 500 },
  { height: 45, ms: 290 },
  { height: 14, ms: 190 },
]
const GREY_MS = 260
const GREY_HOLD_MS = 200
const FADE_MS = 300
// The page's handover and the error's fade are both the last `LEAVE_MS`.

export type Ending = 'page' | 'error'

export interface Scene {
  /** The dot's middle. */
  x: number
  y: number
  /** Its squash and stretch, 1 at rest. */
  wide: number
  tall: number
  /** 0 blue, 1 grey. */
  grey: number
  /** The word's shift to the right: the « C. » starts in the middle. */
  slide: number
  /** a, p, i: how far under its place, and how visible. */
  letters: { down: number; shown: number }[]
  /** 0 → 1 while the opening hands over to the page. */
  leave: number
  done: boolean
}

function clamp(value: number): number {
  'worklet'
  return Math.min(1, Math.max(0, value))
}

function easeOut(p: number): number {
  'worklet'
  return 1 - (1 - p) ** 3
}

function easeInOut(p: number): number {
  'worklet'
  return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
}

/** A thrown ball: straight across, free fall up and down, stretched by speed. */
function arc(
  throwOf: {
    from: { x: number; y: number }
    to: { x: number; y: number }
    top: number
  },
  p: number,
) {
  'worklet'
  const { from, to, top } = throwOf
  const up = Math.sqrt(from.y - top)
  const down = Math.sqrt(to.y - top)
  const turn = up / (up + down)
  const y =
    p < turn
      ? top + (from.y - top) * (1 - p / turn) ** 2
      : top + (to.y - top) * ((p - turn) / (1 - turn)) ** 2
  const speed = Math.abs(p - turn) / Math.max(turn, 1 - turn)
  const stretch = p <= 0 || p >= 1 ? 1 : 1 + 0.12 * speed
  return {
    x: from.x + (to.x - from.x) * p,
    y,
    wide: 1 / stretch,
    tall: stretch,
  }
}

/** A bounce on the spot: squashed on the floor at both ends. */
function bounce(p: number, height: number) {
  'worklet'
  const flat = { x: START_X, y: GROUND, wide: 1.16, tall: 0.8 }
  if (p < FLOOR || p > 1 - FLOOR) {
    const press = p < FLOOR ? 1 - p / FLOOR : (p - (1 - FLOOR)) / FLOOR
    return {
      ...flat,
      wide: 1 + 0.16 * press,
      tall: 1 - 0.2 * press,
    }
  }
  const spot = { x: START_X, y: GROUND }
  return arc(
    { from: spot, to: spot, top: GROUND - height },
    (p - FLOOR) / (1 - 2 * FLOOR),
  )
}

const HIDDEN = { down: RISE, shown: 0 }

function waiting(time: number): Scene {
  'worklet'
  const ball = bounce((time % BOUNCE_MS) / BOUNCE_MS, BOUNCE_HEIGHT)
  return {
    ...ball,
    grey: 0,
    slide: SLIDE,
    letters: [HIDDEN, HIDDEN, HIDDEN],
    leave: 0,
    done: false,
  }
}

/** The dot settling on the i: it sinks, springs up, comes home. */
function settle(p: number) {
  'worklet'
  const keys = [
    { at: 0, y: -598, wide: 1, tall: 1 },
    { at: 0.22, y: -580, wide: 1.16, tall: 0.82 },
    { at: 0.55, y: -690, wide: 0.94, tall: 1.06 },
    { at: 0.8, y: -652, wide: 1, tall: 1 },
    { at: 1, y: HOME.y, wide: 1, tall: 1 },
  ]
  let n = 1
  while (n < keys.length - 1 && p > keys[n].at) n += 1
  const a = keys[n - 1]
  const b = keys[n]
  const q = easeInOut(clamp((p - a.at) / (b.at - a.at)))
  return {
    x: HOME.x,
    y: a.y + (b.y - a.y) * q,
    wide: a.wide + (b.wide - a.wide) * q,
    tall: a.tall + (b.tall - a.tall) * q,
  }
}

/** When each hop starts and lands, from the moment the server answered. */
function hopTimes() {
  'worklet'
  const times: { start: number; land: number }[] = []
  let at = 0
  for (const hop of HOPS) {
    times.push({ start: at, land: at + hop.ms })
    at += hop.ms + REST_MS
  }
  return times
}

/** A letter comes up during its hop, and gives when the dot lands. */
function letter(t: number, start: number, land: number) {
  'worklet'
  const ms = land - start
  const out = easeOut(clamp((t - start - ms * 0.18) / (ms * 0.62)))
  const since = (t - land) / GIVE_MS
  const give =
    since <= 0 || since >= 1
      ? 0
      : since < 0.3
        ? since / 0.3
        : 1 - easeOut((since - 0.3) / 0.7)
  return { down: RISE * (1 - out) + GIVE * give, shown: out }
}

/** How long the word takes, from the answer to the handover's end. */
export const PAGE_MS =
  HOPS.reduce((sum, hop) => sum + hop.ms, 0) +
  REST_MS * (HOPS.length - 1) +
  SETTLE_MS +
  HOLD_MS +
  LEAVE_MS

function toPage(t: number): Scene {
  'worklet'
  const times = hopTimes()
  const last = times[times.length - 1].land
  let ball = { ...settle(clamp((t - last) / SETTLE_MS)) }
  let from = { x: START_X, y: GROUND }
  for (let n = 0; n < HOPS.length; n += 1) {
    const hop = HOPS[n]
    const { start, land } = times[n]
    if (t < land) {
      ball = arc({ from, to: hop, top: hop.top }, clamp((t - start) / hop.ms))
      break
    }
    // Resting on a back: pressed into it, then round again.
    if (n < HOPS.length - 1 && t < land + REST_MS) {
      const press = Math.sin(((t - land) / REST_MS) * Math.PI)
      ball = {
        x: hop.x,
        y: hop.y + 22 * press,
        wide: 1 + 0.14 * press,
        tall: 1 - 0.16 * press,
      }
      break
    }
    from = hop
  }
  const leaveAt = last + SETTLE_MS + HOLD_MS
  return {
    ...ball,
    grey: 0,
    slide: SLIDE * (1 - easeInOut(clamp(t / SLIDE_MS))),
    letters: times.map(({ start, land }) => letter(t, start, land)),
    leave: easeOut(clamp((t - leaveAt) / LEAVE_MS)),
    done: t >= leaveAt + LEAVE_MS,
  }
}

/** How long the last breaths take, to the end of the fade. */
export const ERROR_MS =
  BREATHS.reduce((sum, breath) => sum + breath.ms, 0) +
  GREY_MS +
  GREY_HOLD_MS +
  FADE_MS

function toError(t: number): Scene {
  'worklet'
  let at = 0
  let ball = { x: START_X, y: GROUND, wide: 1, tall: 1 }
  for (const breath of BREATHS) {
    if (t < at + breath.ms) {
      ball = bounce((t - at) / breath.ms, breath.height)
      break
    }
    at += breath.ms
  }
  const still = BREATHS.reduce((sum, breath) => sum + breath.ms, 0)
  const fadeAt = still + GREY_MS + GREY_HOLD_MS
  return {
    ...ball,
    grey: clamp((t - still) / GREY_MS),
    slide: SLIDE,
    letters: [HIDDEN, HIDDEN, HIDDEN],
    leave: clamp((t - fadeAt) / FADE_MS),
    done: t >= fadeAt + FADE_MS,
  }
}

/** The floor contact that follows `time`: the dot never leaves mid-air. */
export function nextFloor(time: number): number {
  'worklet'
  return Math.ceil(time / BOUNCE_MS) * BOUNCE_MS
}

/**
 * The picture at `time`. `endAt` is the floor contact after the server
 * answered, or null while it has not.
 */
export function sceneAt(
  time: number,
  endAt: number | null,
  ending: Ending,
): Scene {
  'worklet'
  if (endAt === null || time < endAt) return waiting(time)
  return ending === 'page' ? toPage(time - endAt) : toError(time - endAt)
}
