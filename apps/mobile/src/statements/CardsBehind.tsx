import { COMPARISON_TINTS } from '@capi/shared/source-comparison'
import { View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'

/** The cards seen under the first one: how far in, and how faded. */
const BEHIND = [
  { inset: 12, foot: 7, tint: COMPARISON_TINTS.behind[0] },
  { inset: 24, foot: 0, tint: COMPARISON_TINTS.behind[1] },
]
/** The room they take under the first card: its parent's bottom padding. */
export const PILE_FOOT = 14

/**
 * The edges of the cards under a pile's first one, two at most (the owner's
 * « Piles de cartes », #1526, #1649), the web's own. Its parent leaves
 * `PILE_FOOT` at its foot and draws the first card after it.
 */
export function CardsBehind({ count }: { count: number }) {
  const theme = useTheme()
  return BEHIND.slice(0, Math.max(0, count))
    .reverse()
    .map(({ inset, foot, tint }) => (
      <View
        key={inset}
        style={{
          position: 'absolute',
          left: inset,
          right: inset,
          bottom: foot,
          height: 56,
          borderRadius: 24,
          backgroundColor: mix(theme.primary, theme.background, tint / 100),
        }}
      />
    ))
}
