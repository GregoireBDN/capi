/** A character's width in Instrument Sans, at most, in em. */
const CHARACTER = 0.55

/**
 * The size of a few words side by side (`texts`) in a bar as wide as its
 * container: `size` px, smaller only when they do not all hold. `padding`:
 * both sides of each, in px.
 */
export function barTextSize(
  texts: readonly string[],
  size: number,
  padding: number,
): string {
  const words = texts.filter(Boolean)
  const wide =
    words.join('').length * CHARACTER + (words.length * padding) / size
  return `min(${size}px, calc((100cqi - 8px) / ${wide.toFixed(2)}))`
}
