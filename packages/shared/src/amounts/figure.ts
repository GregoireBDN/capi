/**
 * An amount typed as the big figure of a money panel's card (#1631), for the
 * web and the phone: its thousands set apart as it is typed, and its size, so
 * it always fits its card.
 */

const THIN_SPACE = '\u202f'
const NO_BREAK_SPACE = '\u00a0'

/** « 13800,5 » → « 13 800,5 »: what is shown; the text kept has no space. */
export function groupedAmount(text: string): string {
  return text.replace(/^\d+/, (digits) =>
    digits.replace(/\B(?=(\d{3})+$)/g, THIN_SPACE),
  )
}

const ungrouped = (text: string) => text.replace(/\s/g, '')

/**
 * What the field's new text says, without its spaces. Deleting a space
 * deletes the digit before it: the space would only come back.
 */
export function typedFigure(shown: string, text: string): string {
  const typed = ungrouped(text)
  if (text.length !== shown.length - 1 || typed !== ungrouped(shown))
    return typed
  let at = 0
  while (text[at] === shown[at]) at++
  return ungrouped(text.slice(0, at - 1) + text.slice(at))
}

/** Advances of the narrow figure face, tightened by 2 %, in em. */
const DIGIT = 0.48
const NARROW: Record<string, number> = {
  [THIN_SPACE]: 0.17,
  [NO_BREAK_SPACE]: 0.13,
  ',': 0.22,
}

/** About how wide the figure is, in em of its own size. */
export function figureWidth(text: string): number {
  const width = [...(text || '0')].reduce(
    (sum, character) => sum + (NARROW[character] ?? DIGIT),
    0,
  )
  return Math.round(width * 1000) / 1000
}

/** « € » after it and the space between them, in em of the figure. */
export const FIGURE_UNIT = 0.6

/** The figure's size (px, or points on the phone): smaller as it grows. */
export function figureSize(text: string): number {
  if (text.length <= 4) return 80
  if (text.length <= 6) return 72
  if (text.length <= 8) return 60
  if (text.length <= 11) return 46
  return 34
}
