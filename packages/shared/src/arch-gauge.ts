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
 * The arcs of the values, in their order, filling the half ring from end
 * to end. A value at or under zero has no arc (an overdrawn account weighs
 * nothing). A tiny part keeps the shortest length, taken from the longer
 * arcs, so the last arc always ends where the arch ends.
 */
export function archArcs(
  values: readonly number[],
  shape: ArchShape,
): ArchArc[] {
  const drawn = values.flatMap((value, index) =>
    value > 0 ? [{ index, weight: value }] : [],
  )
  if (drawn.length === 0) return []
  const room = shape.half - shape.gap * (drawn.length - 1)
  const lengths = fitLengths(
    drawn.map(({ weight }) => weight),
    room,
    shape.min,
  )
  let start = 0
  return drawn.map(({ index }, position) => {
    const length = lengths[position]
    const arc = { index, start, length, middle: start + length / 2 }
    start += length + shape.gap
    return arc
  })
}

/**
 * `room` shared out by weight, no share under `min`: the parts that would
 * be shorter take `min`, the others share what is left, again and again
 * until none is too short.
 */
function fitLengths(weights: number[], room: number, min: number): number[] {
  const lengths = weights.map(() => 0)
  let open = weights.map((_, position) => position)
  let left = room
  for (;;) {
    const total = open.reduce((sum, position) => sum + weights[position], 0)
    const short = open.filter(
      (position) => (weights[position] / total) * left < min,
    )
    // Every part is too short: there is no room for `min`, share evenly.
    if (short.length === open.length) {
      for (const position of open) lengths[position] = left / open.length
      return lengths
    }
    if (short.length === 0) {
      for (const position of open)
        lengths[position] = (weights[position] / total) * left
      return lengths
    }
    for (const position of short) lengths[position] = min
    left -= min * short.length
    open = open.filter((position) => !short.includes(position))
  }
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

/**
 * The gauge's drawing, in the units of a view 40 wide and 20 high: the
 * ring's circumference is 100, so a share of the half ring is a length.
 * The web's SVG and the phone's are drawn from the same figures (#1546).
 */
export const ARCH_VIEW = { width: 40, height: 20, centre: 20 }
export const ARCH_RING = { radius: 15.915, width: 5.5 }
/** The top half of the ring: 50 of its 100. */
export const ARCH_SHAPE: ArchShape = { half: 50, gap: 1.2, min: 1.5 }
/** The shortest arc that carries its icon. */
export const ARCH_ICON_ROOM = 5.5
/** The widest gauge, and its figure's size there, in phone points. */
export const ARCH_MAX = { width: 352, figure: 57.75 }
/** The width left to the figure between the arch's feet, out of 100. */
export const ARCH_INSIDE = 54

/** Widths in the figure's narrow face, in em. */
const GLYPH_EM = { digit: 0.58, gap: 0.18, other: 0.7 }

/** How wide a figure is written, in em of its own size. */
export function archFigureWidth(text: string): number {
  let width = 0
  for (const glyph of text) {
    if (/\d/.test(glyph)) width += GLYPH_EM.digit
    else if (/\s/u.test(glyph)) width += GLYPH_EM.gap
    else width += GLYPH_EM.other
  }
  return Math.max(width, 1)
}

/**
 * The figure's size under an arch `width` wide: its full size when it has
 * the room, smaller so « 1 000 000 € » stays between the arch's feet.
 */
export function archFigureSize(text: string, width: number): number {
  const full = (width * ARCH_MAX.figure) / ARCH_MAX.width
  const fitting = (width * ARCH_INSIDE) / 100 / archFigureWidth(text)
  return Math.min(full, fitting)
}
