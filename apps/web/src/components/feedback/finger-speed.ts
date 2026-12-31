/** The finger's speed is read over its last moments. */
const RECENT_MS = 80

/** Where a finger was along its way, and when. */
export interface FingerPoint {
  at: number
  moment: number
}

/** Points a second as it is let go; none once it has stood still. */
export function fingerSpeed(
  points: readonly FingerPoint[],
  now: number,
): number {
  const last = points.at(-1)
  if (!last || now - last.moment > RECENT_MS) return 0
  const first = points.find(({ moment }) => last.moment - moment <= RECENT_MS)
  if (!first || first.moment === last.moment) return 0
  return ((last.at - first.at) / (last.moment - first.moment)) * 1000
}
