/** The geometry of the bars and curves, apart from their drawing. */

/** `value / max` between 0 and 1; 0 for an empty `max`. */
export function shareOf(value: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(value)) return 0
  return Math.min(Math.max(value / max, 0), 1)
}

export interface Box {
  width: number
  height: number
  pad: number
}

/** Where each value sits in the box, the lowest at its foot. */
export function curvePoints(values: number[], { width, height, pad }: Box) {
  const last = Math.max(values.length - 1, 1)
  const low = Math.min(...values)
  const span = Math.max(...values) - low
  return values.map((value, i) => ({
    x: pad + (i / last) * (width - 2 * pad),
    // All equal: a flat line at mid-height rather than on the floor.
    y:
      span === 0
        ? height / 2
        : height - pad - ((value - low) / span) * (height - 2 * pad),
  }))
}

export const linePath = (points: { x: number; y: number }[]) =>
  points
    .map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')

/** The point of a curve nearest to a finger at `x`. */
export function nearestPoint(
  x: number,
  count: number,
  { width, pad }: Pick<Box, 'width' | 'pad'>,
) {
  const share = (x - pad) / (width - 2 * pad || 1)
  return Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))))
}

/** The column under a finger at `x`. */
export function columnAt(x: number, count: number, width: number) {
  return Math.min(
    count - 1,
    Math.max(0, Math.floor((x / (width || 1)) * count)),
  )
}

/** The bars' top and height around the zero line, negatives below it. */
export function barScale(values: number[], height: number) {
  const high = Math.max(0, ...values)
  const low = Math.min(0, ...values)
  const unit = height / (high - low || 1)
  return {
    zero: high * unit,
    bar: (value: number) => ({
      top: (high - Math.max(value, 0)) * unit,
      height: Math.abs(value) * unit,
    }),
  }
}

export interface Arc {
  start: number
  share: number
  color: string
}

/** Parts as arcs of a ring, one after the other, never past a full turn. */
export function ringArcs(
  parts: readonly { value: number; color: string }[],
  total: number,
): Arc[] {
  const arcs: Arc[] = []
  let start = 0
  for (const { value, color } of parts) {
    const share = Math.min(shareOf(value, total), 1 - start)
    if (!(share > 0)) continue
    arcs.push({ start, share, color })
    start += share
  }
  return arcs
}
