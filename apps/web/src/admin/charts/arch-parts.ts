import { archPoint } from '@capi/shared/arch-gauge'

/** The arch in a view of 200 by 100, its feet on the bottom edge. */
const CENTRE = 100
const OUTER = 100
const INNER = 72
/** Between two parts, in half turns: less when they are many. */
const GAP = 0.014
const GAP_SHARE = 0.28
const CORNER = 5
const CORNER_SHARE = 0.3

/**
 * The arch cut in `count` equal parts with rounded corners (#1683), as SVG
 * paths from left to right: one part a tester, 3 or 50 of them.
 */
export function archParts(count: number): string[] {
  const step = 1 / count
  const gap = Math.min(GAP, step * GAP_SHARE)
  // The first and the last part stand flat on the arch's feet.
  return Array.from({ length: count }, (_, i) =>
    partPath(
      i * step + (i > 0 ? gap / 2 : 0),
      (i + 1) * step - (i < count - 1 ? gap / 2 : 0),
    ),
  )
}

function partPath(from: number, to: number) {
  const inside = (to - from) * Math.PI * INNER
  const corner = Math.min(CORNER, inside * CORNER_SHARE)
  const out = corner / (Math.PI * OUTER)
  const into = corner / (Math.PI * INNER)
  const at = (along: number, radius: number) => {
    const { x, y } = archPoint(along, 1)
    return `${(CENTRE + radius * x).toFixed(2)} ${(CENTRE + radius * y).toFixed(2)}`
  }
  return [
    `M${at(from + out, OUTER)}`,
    `A${OUTER} ${OUTER} 0 0 1 ${at(to - out, OUTER)}`,
    `Q${at(to, OUTER)} ${at(to, OUTER - corner)}`,
    `L${at(to, INNER + corner)}`,
    `Q${at(to, INNER)} ${at(to - into, INNER)}`,
    `A${INNER} ${INNER} 0 0 0 ${at(from + into, INNER)}`,
    `Q${at(from, INNER)} ${at(from, INNER + corner)}`,
    `L${at(from, OUTER - corner)}`,
    `Q${at(from, OUTER)} ${at(from + out, OUTER)}Z`,
  ].join('')
}
