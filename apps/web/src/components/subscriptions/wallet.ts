/**
 * The vivid colours of the subscriptions' wallet cards (« B ·
 * Portefeuille »): the chart palette, without its yellow and pink, on
 * which white text does not read.
 */
const WALLET_COLORS = [
  'var(--chart-7)',
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-8)',
  'var(--chart-6)',
] as const

/**
 * Each card's colour, by its place in the wallet (`items` in the order
 * shown): the palette in turn, so two cards side by side never share one,
 * even when all are of one category (all violet).
 */
export function walletColors(
  items: readonly { id: string }[],
): Map<string, string> {
  return new Map(
    items.map((item, index) => [
      item.id,
      WALLET_COLORS[index % WALLET_COLORS.length],
    ]),
  )
}

/** The colour of an item outside the wallet (a fixed cost's next debit). */
export const OUTSIDE_WALLET_COLOR = 'var(--primary)'

/**
 * A wallet card's fill: the colour, darker towards the bottom right, so
 * the white text keeps its contrast on the lighter colours.
 */
export function walletFill(color: string): string {
  return `linear-gradient(135deg, color-mix(in oklab, ${color} 92%, black), color-mix(in oklab, ${color} 68%, black))`
}
