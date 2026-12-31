import type { FigureSlice } from '@capi/shared/figure-bar'
import { useWindowDimensions, View } from 'react-native'
import { PALE, textOn, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'
import { BAR_AROUND, BAR_HEIGHT } from './FigureBar'

const INNER = 12
/** In a panel, or on a page as Budget's rows (`row`). */
const PANEL = { height: BAR_HEIGHT, end: 18 } as const
const ROW = { height: 36, end: 13 } as const
/** How strong the colour is under a part that takes from the whole. */
const AGAINST = 0.18
const TEXT = 16
const PADDING = 7
/** A character's width at most, in em. */
const CHARACTER = 0.55
/** A slice without words is still seen. */
const THIN = 8
/** Past it the slices come closer. */
const MANY = 8

const roomOf = (text: string) =>
  text ? text.length * TEXT * CHARACTER + 2 * PADDING : THIN

/**
 * A whole cut in slices under a panel's big figure (#1691): a bill between
 * those who share it, a target between what is planned and its margin. Mine
 * is in colour, pale while still to come, orange when it takes from the
 * whole. `row`: the thinner bar of a page (a person's refund, #1829). The
 * web's `SliceBar`.
 */
export function SliceBar({
  slices,
  color,
  label,
  row = false,
}: {
  slices: readonly FigureSlice[]
  color: string
  /** Read out in the slices' place. */
  label: string
  row?: boolean
}) {
  const theme = useTheme()
  const { height, end } = row ? ROW : PANEL
  const { width } = useWindowDimensions()
  const gap = slices.length > MANY ? 2 : 4
  const room = width - BAR_AROUND - gap * (slices.length - 1)
  const asked = slices.reduce((sum, { text }) => sum + roomOf(text), 0)
  // Smaller only when the words do not all hold, on a narrow phone.
  const shrink = Math.min(1, room / asked)
  const ink = (mine: boolean, tone: FigureSlice['tone']) => {
    if (tone) return tone === 'pale' ? theme.foreground : theme.amber
    return mine ? textOn(color, theme) : theme.muted
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ height, flexDirection: 'row', gap }}
    >
      {slices.map(({ size, text, mine, tone }, index) => {
        const first = index === 0 ? end : INNER
        const last = index === slices.length - 1 ? end : INNER
        return (
          <View
            key={index}
            style={{
              flexGrow: size,
              flexBasis: 0,
              minWidth: roomOf(text) * shrink,
              alignItems: 'center',
              justifyContent: 'center',
              borderTopLeftRadius: first,
              borderBottomLeftRadius: first,
              borderTopRightRadius: last,
              borderBottomRightRadius: last,
              overflow: 'hidden',
              backgroundColor: tone ? undefined : mine ? color : theme.track,
            }}
          >
            {tone && (
              <View
                style={{
                  position: 'absolute',
                  inset: 0,
                  opacity: tone === 'pale' ? PALE : AGAINST,
                  backgroundColor: tone === 'pale' ? color : theme.amber,
                }}
              />
            )}
            <T
              size={TEXT * shrink}
              weight={600}
              tabular
              color={ink(mine, tone)}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {text}
            </T>
          </View>
        )
      })}
    </View>
  )
}
