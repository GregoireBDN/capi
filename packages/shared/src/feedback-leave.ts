/**
 * Leaving « Un retour » with the finger (the owner, 2026-12-31): pulled to
 * the right, where it came from, or down, the picture grows back into the
 * screen under the finger. Shared by the web and the phone app, which reads
 * it on its drawing thread. `pulled`: 0 the picture in its place, 1 the
 * whole screen.
 */

export const LEAVE = {
  /** The finger goes this far, one way more than the other, to take it. */
  takes: 10,
  /** Let go past this share of the way, or this many points, it leaves. */
  share: 0.35,
  most: 120,
  /** Thrown: points a second, and the least it has moved. */
  thrown: 450,
  least: 16,
  /** The way is never shorter: a small move must not do it all. */
  shortest: 160,
  /** Going back to its place. */
  backMs: 300,
} as const

export type LeaveWay = 'right' | 'down'

/**
 * Which way a finger that has moved by `x` and `y` leaves: `null` when it is
 * too early to say, `false` when it does something else (a scroll up, a
 * swipe to the left).
 */
export function leaveWay(x: number, y: number): LeaveWay | false | null {
  'worklet'
  if (Math.max(Math.abs(x), Math.abs(y)) < LEAVE.takes) return null
  if (x > Math.abs(y)) return 'right'
  if (y > Math.abs(x)) return 'down'
  return false
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * How far the picture's edge has to go to reach the screen's: the finger
 * goes as far, so that the edge moves with it.
 */
export function leaveLength(
  way: LeaveWay,
  picture: Box,
  screen: { width: number; height: number },
): number {
  'worklet'
  const left =
    way === 'right'
      ? screen.width - picture.x - picture.width
      : screen.height - picture.y - picture.height
  return Math.max(LEAVE.shortest, left)
}

/** Held where it stood at `from`, then moved by `travel` points. */
export function leavePulled(from: number, travel: number, length: number) {
  'worklet'
  return Math.max(0, Math.min(1, from + travel / length))
}

/** Let go there, at `speed` points a second: does it leave? */
export function leaves(pulled: number, length: number, speed = 0): boolean {
  'worklet'
  if (speed < -LEAVE.thrown) return false
  const gone = pulled * length
  if (speed > LEAVE.thrown && gone > LEAVE.least) return true
  return gone > Math.min(length * LEAVE.share, LEAVE.most)
}

/** The rest of the way starts about as fast as the finger was. */
export function leaveMs(pulled: number, length: number, speed: number) {
  'worklet'
  const rest = (1 - pulled) * length
  const ms = (rest / Math.max(speed, 900)) * 2200
  return Math.round(Math.max(180, Math.min(380, ms)))
}

/** The curve of that rest: quick at first, then settling. */
export const LEAVE_CURVE = [0.2, 0.6, 0.35, 1] as const
