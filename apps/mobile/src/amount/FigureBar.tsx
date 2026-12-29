import type { FigureBar as Bar } from '@capi/shared/figure-bar'
import { useWindowDimensions, View } from 'react-native'
import { pale, textOn, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

export const BAR_HEIGHT = 52
const RADIUS = 18
const TEXT = 16.5
const PADDING = 15
/** The panel's and the card's margins, both sides. */
export const BAR_AROUND = 60
/** A character's width at most, in em: the words always hold. */
const CHARACTER = 0.55

const roomOf = (text: string) =>
  text ? text.length * TEXT * CHARACTER + 2 * PADDING : 0

/**
 * The thick bar under a panel's big figure (#1691, the owner's « Une
 * barre »): it says what a subtitle used to, « 56 € payés » in the fill,
 * « reste 24 € » at its end, and moves with the figure. What is wrong takes
 * its place, so the card keeps its height. The web's `FigureBar`.
 */
export function FigureBar({
  bar: { share, said, rest, over },
  color,
  label,
  error,
}: {
  bar: Bar
  color: string
  /** What it measures, for VoiceOver. */
  label: string
  error?: string | null
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  if (error) return <Wrong>{error}</Wrong>
  // Smaller only when the two sides do not hold, on a narrow phone.
  const shrink = Math.min(
    1,
    (width - BAR_AROUND) / Math.max(roomOf(said) + roomOf(rest), 1),
  )
  const fill = over ? theme.over : color
  const empty = share <= 0
  const words = { size: TEXT * shrink, weight: 600, tabular: true } as const
  const side = {
    paddingHorizontal: PADDING * shrink,
    justifyContent: 'center',
  } as const
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ text: [said, rest].filter(Boolean).join(', ') }}
      style={{
        height: BAR_HEIGHT,
        borderRadius: RADIUS,
        overflow: 'hidden',
        flexDirection: 'row',
        // Past the figure it is full: what is too much is said on it.
        backgroundColor: over ? fill : pale(fill, theme.card, theme),
      }}
    >
      <View
        style={{
          ...side,
          flexGrow: Math.max(share, 0.001),
          flexBasis: 0,
          minWidth: roomOf(said) * shrink,
          borderRadius: RADIUS,
          backgroundColor: empty ? undefined : fill,
        }}
      >
        <T
          {...words}
          color={empty ? theme.muted : textOn(fill, theme)}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {said}
        </T>
      </View>
      {(rest !== '' || share < 1) && (
        <View
          style={{
            ...side,
            flexGrow: Math.max(1 - share, 0.001),
            flexBasis: 0,
            minWidth: roomOf(rest) * shrink,
            alignItems: 'flex-end',
          }}
        >
          <T
            {...words}
            color={over ? textOn(fill, theme) : theme.muted}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {rest}
          </T>
        </View>
      )}
    </View>
  )
}

/** Why the amount can't be saved, in the bar's place. */
export function Wrong({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View style={{ minHeight: BAR_HEIGHT, justifyContent: 'center' }}>
      <T
        size={16.5}
        color={theme.destructive}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{ textAlign: 'center' }}
      >
        {children}
      </T>
    </View>
  )
}
