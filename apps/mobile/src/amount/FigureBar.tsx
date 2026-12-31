import type { FigureBar as Bar } from '@capi/shared/figure-bar'
import { useWindowDimensions, View } from 'react-native'
import { mix, PALE, pale, textOn, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

export const BAR_HEIGHT = 52
const RADIUS = 18
const TEXT = 16.5
const PADDING = 15
/** The panel's and the card's margins, both sides. */
export const BAR_AROUND = 60
/** A character's width at most, in em: the words always hold. */
const CHARACTER = 0.55

/** In a row of a list (#1814, « Barre avec les montants »). */
const ROW = { height: 36, radius: 13, text: 16.5, padding: 12 } as const
const PANEL = {
  height: BAR_HEIGHT,
  radius: RADIUS,
  text: TEXT,
  padding: PADDING,
} as const

const roomOf = (
  text: string,
  size: number = TEXT,
  padding: number = PADDING,
) => (text ? text.length * size * CHARACTER + 2 * padding : 0)

/** What VoiceOver reads; without a label the row around says it. */
const read = (label: string | undefined, words: string[]) =>
  label
    ? {
        accessible: true,
        accessibilityRole: 'progressbar' as const,
        accessibilityLabel: label,
        accessibilityValue: { text: words.filter(Boolean).join(', ') },
      }
    : { accessible: false }

/**
 * The words outside the fill: grey in a panel; in a row, « 0 € » in ink and
 * what is left in the row's own colour.
 */
const inksOf = (row: boolean, fill: string, theme: Theme) =>
  row
    ? { none: theme.foreground, rest: mix(fill, theme.foreground, 0.7) }
    : { none: theme.muted, rest: theme.muted }

/**
 * The thick bar under a panel's big figure (#1691, the owner's « Une
 * barre »): it says what a subtitle used to, « 56 € payés » in the fill,
 * « reste 24 € » at its end, and moves with the figure. What is wrong takes
 * its place, so the card keeps its height. The web's `FigureBar`.
 */
export function FigureBar({
  bar: { share, said, rest, over, coming = 0 },
  color,
  label,
  error,
  size = 'panel',
}: {
  bar: Bar
  color: string
  /** What it measures, for VoiceOver; without it the row around says it. */
  label?: string
  error?: string | null
  /** `row`: 36px, in a row of a list. */
  size?: 'panel' | 'row'
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  if (error) return <Wrong>{error}</Wrong>
  const row = size === 'row'
  const { height, radius, text, padding } = row ? ROW : PANEL
  const room = (words: string) => roomOf(words, text, padding)
  // Smaller only when the two sides do not hold, on a narrow phone; a row's
  // two amounts always do.
  const shrink = row
    ? 1
    : Math.min(1, (width - BAR_AROUND) / Math.max(room(said) + room(rest), 1))
  const fill = over ? theme.over : color
  const empty = share <= 0
  const words = { size: text * shrink, weight: 600, tabular: true } as const
  const side = {
    paddingHorizontal: padding * shrink,
    justifyContent: 'center',
  } as const
  const next = empty ? 0 : coming
  const inks = inksOf(row, fill, theme)
  return (
    <View
      {...read(label, [said, rest])}
      style={{
        height,
        borderRadius: radius,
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
          minWidth: room(said) * shrink,
          borderRadius: radius,
          ...(next > 0 && {
            borderTopRightRadius: 0,
            borderBottomRightRadius: 0,
          }),
          backgroundColor: empty ? undefined : fill,
        }}
      >
        <T
          {...words}
          color={empty ? inks.none : textOn(fill, theme)}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {said}
        </T>
      </View>
      {next > 0 && (
        <View
          style={{
            flexGrow: next,
            flexBasis: 0,
            borderTopRightRadius: radius,
            borderBottomRightRadius: radius,
            backgroundColor: mix(fill, theme.card, PALE),
          }}
        />
      )}
      {(rest !== '' || share < 1) && (
        <View
          style={{
            ...side,
            flexGrow: Math.max(1 - share - next, 0.001),
            flexBasis: 0,
            minWidth: room(rest) * shrink,
            alignItems: 'flex-end',
          }}
        >
          <T
            {...words}
            color={over ? textOn(fill, theme) : inks.rest}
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
