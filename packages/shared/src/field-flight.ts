/**
 * A page's own search field, which turns into the folded header's round
 * magnifier on a phone (the dashboard's « Demander à Capi », the owner,
 * 2026-12-31, #1869), the same way in the web and the phone app: it flies
 * once it touches the folded line, and back when it is in sight again.
 */

/** How long it takes to the header, then back to the page, in ms. */
export const FIELD_FLIGHT = { up: 400, back: 280 }

/**
 * Its shape `at` a moment of its way, from 0, the page's field, to 1, the
 * round key: it narrows towards the keys first, then climbs into the line,
 * so that it never passes over the page's title.
 */
export function fieldFlight(at: number): { narrows: number; climbs: number } {
  'worklet'
  const left = 1 - Math.min(1, Math.max(0, at / 0.85))
  const up = Math.min(1, Math.max(0, (at - 0.15) / 0.85))
  return { narrows: 1 - left * left * left, climbs: up * up * (3 - 2 * up) }
}
