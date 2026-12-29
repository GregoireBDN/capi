import { COMPARISON_TINTS } from '@capi/shared/source-comparison'

/** The cards seen under the first one: how far in, and how faded. */
const BEHIND = [
  { inset: 12, foot: 7, tint: COMPARISON_TINTS.behind[0] },
  { inset: 24, foot: 0, tint: COMPARISON_TINTS.behind[1] },
]
/** The room they take under the first card: its parent's padding. */
export const PILE_FOOT = 14

/**
 * The edges of the cards under a pile's first one, two at most (the owner's
 * « Piles de cartes », #1526, #1649). Its parent is `relative`, with
 * `PILE_FOOT` left at its foot, and draws the first card after it.
 */
export function CardsBehind({ count }: { count: number }) {
  return BEHIND.slice(0, Math.max(0, count))
    .reverse()
    .map(({ inset, foot, tint }) => (
      <span
        key={inset}
        aria-hidden
        className="absolute h-[56px] rounded-[1.15rem]"
        style={{
          insetInline: inset,
          bottom: foot,
          background: `color-mix(in oklab, var(--primary) ${tint}%, var(--background))`,
        }}
      />
    ))
}
