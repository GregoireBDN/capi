/**
 * A colour gone pale: what is not there yet, or not over (to come, held,
 * free, the month under way). Never stripes (the owner, 2026-12-29, #1726).
 */
export const pale = (color: string) =>
  `color-mix(in oklab, ${color} 35%, transparent)`

/**
 * A colour gone deep, 70 % of it on black: the third shade of a figure drawn
 * in one hue (« Bilan »'s saved block, #1762). The app's `deep`.
 */
export const deep = (color: string) => `color-mix(in srgb, ${color} 70%, black)`

/**
 * A colour at night, 45 % of it on black: what was lost, beside the plain
 * colour of what was gained (#2006). White text on it. The app's `night`.
 */
export const night = (color: string) =>
  `color-mix(in srgb, ${color} 45%, black)`

/** White on a colour that can carry it, dark ink on amber and pink. */
export const textOn = (color: string) =>
  `oklch(from ${color} clamp(0.18, (0.7 - l) * 1000, 1) 0 0)`
