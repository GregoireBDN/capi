/**
 * A money panel that takes one amount after the other (« Mes soldes », #1635):
 * each thing's round badge stands on the card's top edge, the current one in
 * the middle, the others smaller beside it. The same on the web and the phone.
 */

/** What a badge beside the current one keeps of its 80 points: 48. */
const BESIDE = 0.6
/** From the middle to the first one beside, then from one to the next. */
const FIRST = 76
const NEXT = 58

/** The least width of a screen that shows two badges on each side. */
export const WIDE_WALK = 360

export interface BadgeSpot {
  /** From the middle of the card, in points. */
  shift: number
  scale: number
  /** `wide`: only on a screen of `WIDE_WALK` at least. */
  seen: 'always' | 'wide' | 'never'
}

/** Where a badge stands, so many places after the current one (or before). */
export function badgeSpot(places: number): BadgeSpot {
  if (places === 0) return { shift: 0, scale: 1, seen: 'always' }
  const away = Math.abs(places)
  return {
    shift: Math.sign(places) * (FIRST + (away - 1) * NEXT),
    scale: BESIDE,
    seen: away === 1 ? 'always' : away === 2 ? 'wide' : 'never',
  }
}

/**
 * Whether the key of a walk saves here (the last, or all the others typed) or
 * goes on to the next one. One passed over is left as it was.
 */
export const walkSaves = (
  ids: readonly string[],
  done: ReadonlySet<string>,
  current: number,
): boolean =>
  current >= ids.length - 1 ||
  ids.every((id, at) => at === current || done.has(id))
