import { Easing, Extrapolation, interpolate } from 'react-native-reanimated'

/** Where the pieces of a page's header go, whole then folded (#1838). */

/** The header's height under the status bar: whole, then its one line. */
export const HEAD = { whole: 126, line: 58 }
/** A group's tabs under it, and the room they take: whole, then folded. */
export const TABS = { high: 44, room: 54, folded: 60, under: 8 }

/** How far under the header a page's rows start. */
export const FADE = 18

export const EDGE = 20
export const TILE = 54
/** Where the tile's middle is, whole then folded: all sits around it. */
export const MIDDLE = { whole: 85, line: 28 }
export const SMALL_TILE = 35
export const KEY = 44
export const SMALL_KEYS = 0.92
/** The big title and the small one, its line and the words' under it. */
export const TITLE = { size: 27, line: 33, small: 19, smallLine: 23, words: 17 }
/** Between the figure, what is before it and the eye. */
export const GAP = 10
/** Under it the month is said short, « Déc. 2026 », the figure smaller. */
export const NARROW = 360
export const SLIDE = { duration: 280, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }

const CLAMP = Extrapolation.CLAMP

/** From 1 to 0 (or 0 to 1) over a part of the fold. */
export function during(
  fold: number,
  over: [number, number],
  to: [number, number],
) {
  'worklet'
  return interpolate(fold, over, to, CLAMP)
}

/** Of the header's two shapes, the one not shown: neither read nor touched. */
export function unread(hidden: boolean) {
  return {
    pointerEvents: hidden ? 'none' : 'box-none',
    accessibilityElementsHidden: hidden,
    importantForAccessibility: hidden ? 'no-hide-descendants' : 'auto',
  } as const
}
