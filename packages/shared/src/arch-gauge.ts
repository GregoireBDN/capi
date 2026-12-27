/**
 * The arch gauge (« Jauge »): a half ring from left to right over the top,
 * one arc per part as long as its share. Abonnements draws its sections
 * with it, Patrimoine its accounts (the owner, 2026-12-27). Lengths are in
 * the unit the screen gives for the half ring (`half`), so the web's SVG
 * and the phone's draw the same arcs.
 */

export interface ArchArc {
  /** The part's place in the values given. */
  index: number
  /** Where the arc starts, from the left end of the arch. */
  start: number
  /** How long it is drawn: its share less the gap after it. */
  length: number
  /** The middle of what is drawn, where its icon sits. */
  middle: number
}

export interface ArchShape {
  /** The length of the half ring. */
  half: number
  /** Room left between two arcs. */
  gap: number
  /** The shortest arc drawn, so a tiny part stays visible. */
  min: number
}

/**
 * The arcs of the values, in their order. A value at or under zero has no
 * arc (an overdrawn account weighs nothing); the gap follows every arc but
 * the last, so both ends of the gauge stay square.
 */
export function archArcs(
  values: readonly number[],
  shape: ArchShape,
): ArchArc[] {
  const weights = values.map((value) => Math.max(0, value))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  if (total <= 0) return []
  const drawn = weights.flatMap((weight, index) => (weight > 0 ? [index] : []))
  const last = drawn[drawn.length - 1]
  let start = 0
  return drawn.map((index) => {
    const share = (weights[index] / total) * shape.half
    const room = index === last ? 0 : shape.gap
    const length = Math.max(shape.min, share - room)
    const arc = { index, start, length, middle: start + length / 2 }
    start += share
    return arc
  })
}

/**
 * Where a point of the arch is, for a circle of radius 1 centred on 0, 0:
 * `x` from -1 (left end) to 1 (right end), `y` from 0 (the ends) to -1
 * (the top).
 */
export function archPoint(
  along: number,
  half: number,
): { x: number; y: number } {
  const angle = Math.PI * (1 - Math.min(Math.max(along / half, 0), 1))
  return { x: Math.cos(angle), y: -Math.sin(angle) }
}

/** The palest shade keeps this much of the section's colour. */
const PALEST = 0.42

/**
 * How much of its section's colour the part at `position` keeps among
 * `count`: the first is the colour itself, the last the palest. One hue in
 * shades, so a section stays calm (the owner, 2026-12-26).
 */
export function archShade(position: number, count: number): number {
  if (count <= 1) return 1
  return 1 - (position / (count - 1)) * (1 - PALEST)
}

/** From this shade down, the ink on an arc is dark on a light theme. */
export const ARCH_PALE_SHADE = 0.68
