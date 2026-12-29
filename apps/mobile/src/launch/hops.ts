import { DOT_AT_FOOT, DOT_ON_I, DOT_RADIUS, LETTER_TOPS } from '@capi/shared/brand'

/**
 * The way of the dot while the mark opens into the name (#1529): from the
 * foot of the « C » it bounces on the « a », on the « p », and stops over
 * the « i ». Plain figures in the font's units (y grows downwards), read by
 * the scene's animated styles: every function here is a worklet.
 */

interface Point {
  x: number
  y: number
}

/** One bounce: from a point to the next, this high over the straight way. */
interface Hop {
  from: Point
  to: Point
  height: number
}

/** The dot's middle when it stands on a letter. */
const standingOn = (top: Point): Point => ({
  x: top.x,
  y: top.y - DOT_RADIUS,
})
const ON_A = standingOn(LETTER_TOPS.a)
const ON_P = standingOn(LETTER_TOPS.p)

const HOPS: readonly Hop[] = [
  { from: DOT_AT_FOOT, to: ON_A, height: 420 },
  { from: ON_A, to: ON_P, height: 230 },
  { from: ON_P, to: DOT_ON_I, height: 150 },
]

/**
 * One gravity for the three: a bounce lasts as the square root of its
 * height, so a low one is quick and none floats.
 */
const WEIGHTS = HOPS.map(({ height }) => Math.sqrt(height))
const WHOLE = WEIGHTS.reduce((sum, weight) => sum + weight, 0)

/** When each bounce ends, from 0 to 1: the dot touches a letter there. */
export const LANDINGS: readonly number[] = WEIGHTS.map(
  (_, hop) =>
    WEIGHTS.slice(0, hop + 1).reduce((sum, weight) => sum + weight, 0) / WHOLE,
)

/** How long around a landing the dot is flattened, and how much. */
const FLAT_FOR = 0.04
const FLAT = 0.24
/** How long a letter gives way under the dot, and how far. */
const GIVES_FOR = 0.13
const GIVES = 24
/** A letter comes up from this far under its place. */
const RISE = 120

const clamp = (value: number) => {
  'worklet'
  return Math.min(1, Math.max(0, value))
}

/** Slow, fast, slow. */
const smooth = (value: number) => {
  'worklet'
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

/**
 * Where the dot is at `along` (0: at the foot, 1: over the « i »), and how
 * flat (0 to 1) a landing makes it. `lift` is how high over the foot it was
 * when it left, in units: it leaves from there, never from a jump back down.
 */
export function dotAt(along: number, lift: number) {
  'worklet'
  const at = clamp(along)
  let hop = 0
  while (hop < HOPS.length - 1 && at > LANDINGS[hop]) hop += 1
  const start = hop === 0 ? 0 : LANDINGS[hop - 1]
  const t = (at - start) / (LANDINGS[hop] - start)
  const { from, to, height } = HOPS[hop]
  const fromY = hop === 0 ? from.y - lift : from.y
  let flat = 0
  // Only the letters are hit: the dot stops over the « i » without a touch.
  for (let landing = 0; landing < LANDINGS.length - 1; landing += 1)
    flat = Math.max(flat, 1 - Math.abs(at - LANDINGS[landing]) / FLAT_FOR)
  return {
    x: from.x + (to.x - from.x) * t,
    y: fromY + (to.y - fromY) * t - 4 * height * t * (1 - t),
    flat: clamp(flat) * FLAT,
  }
}

/**
 * How a letter is at `along`: `seen` from 0 to 1, and how far under its
 * place (units). It comes up while the dot flies to it, is whole when the
 * dot lands, and gives way under it, the « i » excepted, which is not hit.
 */
export function letterAt(along: number, letter: number) {
  'worklet'
  const landing = LANDINGS[letter]
  const start = letter === 0 ? 0 : LANDINGS[letter - 1]
  const span = landing - start
  // Not before the dot has left the place the « a » takes at the foot.
  const comes = clamp((along - start - span * 0.38) / (span * 0.5))
  const since = (along - landing) / GIVES_FOR
  const hit = letter < LANDINGS.length - 1 && since > 0 && since < 1
  return {
    seen: clamp(comes * 3),
    under:
      RISE * (1 - smooth(comes)) +
      (hit ? GIVES * Math.sin(Math.PI * since) : 0),
  }
}
