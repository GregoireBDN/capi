/**
 * Sliding a bottom sheet down to close it (#1165): the pure part of the
 * gesture, kept apart from the DOM so it can be tested.
 */

/** How long a sheet takes to spring back (ms). */
export const SHEET_SPRING_MS = 420

/** The curve a sheet springs back with (iOS sheets'). */
export const SHEET_SPRING = `${SHEET_SPRING_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`

/** A slide out starts at the finger's speed and slows down. */
export const SLIDE_OUT_EASE = 'cubic-bezier(0.2, 0.6, 0.35, 1)'

/**
 * How long the slide out lasts: about as long as the finger's speed would
 * take to cover the rest, never under 160ms nor over 320ms.
 */
export function slideOutMs(distance: number, velocity: number): number {
  const speed = Math.max(velocity, 1.2)
  return Math.round(Math.min(320, Math.max(160, (distance / speed) * 1.6)))
}

/** A finger moving less than this is a tap, not a drag (px). */
export const DRAG_SLOP_PX = 4

/** A flick faster than this closes the sheet, however short (px/ms). */
export const FLICK_PX_PER_MS = 0.5

/**
 * How far the sheet follows a finger: 1:1 downwards; upwards it resists,
 * further and further (rubber band), never more than a few pixels.
 */
export function dragOffset(delta: number): number {
  if (delta >= 0) return delta
  return -Math.min(24, Math.pow(-delta, 0.6))
}

/**
 * Whether letting go closes the sheet: past 30 % of its height (at most
 * 140px down), or a downward flick.
 */
export function closesOnRelease({
  offset,
  height,
  velocity,
}: {
  offset: number
  height: number
  velocity: number
}): boolean {
  if (offset <= 0) return false
  if (velocity > FLICK_PX_PER_MS) return true
  return offset > Math.min(height * 0.3, 140)
}

/** The vertical translation a sheet is drawn at right now (mid-spring too). */
export function currentOffset(transform: string): number {
  if (!transform || transform === 'none') return 0
  const match = /matrix(3d)?\(([^)]+)\)/.exec(transform)
  if (!match) return 0
  const values = match[2]!.split(',').map(Number)
  const y = match[1] ? values[13] : values[5]
  return Number.isFinite(y) ? (y as number) : 0
}
