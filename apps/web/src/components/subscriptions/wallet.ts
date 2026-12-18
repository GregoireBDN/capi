/**
 * Lighter and darker steps of one colour, in turn (« C · Calme et clair »,
 * 2026-12-18): a section's cards all keep its colour (violet subscriptions,
 * blue fixed costs, amber variable costs), and two side by side still look
 * apart. The owner found one colour per item too many.
 */
const SHADES = [
  (color: string) => color,
  (color: string) => `color-mix(in oklab, ${color} 84%, white)`,
  (color: string) => `color-mix(in oklab, ${color} 82%, black)`,
  (color: string) => `color-mix(in oklab, ${color} 72%, white)`,
  (color: string) => `color-mix(in oklab, ${color} 70%, black)`,
] as const

/** Each card's colour, by its place in its section (`items` as shown). */
export function walletColors(
  items: readonly { id: string }[],
  base: string,
): Map<string, string> {
  return new Map(
    items.map((item, index) => [item.id, SHADES[index % SHADES.length](base)]),
  )
}

/**
 * A card's fill: the colour, darker towards the bottom right, so the white
 * text keeps its contrast on the lighter steps.
 */
export function walletFill(color: string): string {
  return `linear-gradient(135deg, color-mix(in oklab, ${color} 92%, black), color-mix(in oklab, ${color} 68%, black))`
}
