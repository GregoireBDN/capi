/**
 * A page's own search field, which turns into the folded header's round
 * magnifier on a phone (the dashboard's « Demander à Capi », the owner,
 * 2026-12-31, #1869), the same way in the web and the phone app. It goes
 * with the finger (the owner, 2027-01-01, « Elle suit ton doigt »): it
 * climbs with its page, no faster, and narrows on its way, so that no hole
 * is left behind and nothing moves by itself.
 */

/** It starts to narrow this far under the folded line, in px. */
export const FIELD_EARLY = 16

/**
 * Where it is on its way: `at` from 0, the page's field, to 1, the round
 * key, and how `narrows` it is there. It narrows fast at first, so that it
 * has left the page's title before it is beside it.
 */
export function fieldFlight({
  under,
  way,
  left,
}: {
  /** How far its top has passed the folded line's foot. */
  under: number
  /** How far that is once its middle is on the line's. */
  way: number
  /** How far the page can still move: one too short keeps its field. */
  left: number
}): { at: number; narrows: number } {
  'worklet'
  if (way - under > left + 1) return { at: 0, narrows: 0 }
  const at = Math.min(
    1,
    Math.max(0, (under + FIELD_EARLY) / (way + FIELD_EARLY)),
  )
  return { at, narrows: 1 - Math.pow(1 - at, 2.3) }
}
