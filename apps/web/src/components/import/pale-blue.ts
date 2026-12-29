import { COMPARISON_TINTS } from '@capi/shared/source-comparison'

/** Capi's blue, pale on the card's own colour, in percent. */
export const paleBlue = (percent: number) =>
  `color-mix(in oklab, var(--primary) ${percent}%, var(--card))`

/** The pale blue card of a statement (#1526, #1649). */
export const PALE_CARD = paleBlue(COMPARISON_TINTS.card)

/** A column on that card, the fuller the bluer; `share` from 0 to 1. */
export const paleColumn = (share: number) =>
  paleBlue(
    COMPARISON_TINTS.column.least + share * COMPARISON_TINTS.column.grows,
  )
