import type { FigureSlice } from '@capi/shared/figure-bar'
import { useWindowDimensions, View } from 'react-native'
import { textOn, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'
import { BAR_AROUND, BAR_HEIGHT } from './FigureBar'

const END = 18
const INNER = 12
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
 * is in colour. The web's `SliceBar`.
 */
export function SliceBar({
  slices,
  color,
  label,
}: {
  slices: readonly FigureSlice[]
  color: string
  /** Read out in the slices' place. */
  label: string
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const gap = slices.length > MANY ? 2 : 4
  const room = width - BAR_AROUND - gap * (slices.length - 1)
  const asked = slices.reduce((sum, { text }) => sum + roomOf(text), 0)
  // Smaller only when the words do not all hold, on a narrow phone.
  const shrink = Math.min(1, room / asked)
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ height: BAR_HEIGHT, flexDirection: 'row', gap }}
    >
      {slices.map(({ size, text, mine }, index) => {
        const first = index === 0 ? END : INNER
        const last = index === slices.length - 1 ? END : INNER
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
              backgroundColor: mine ? color : theme.track,
            }}
          >
            <T
              size={TEXT * shrink}
              weight={600}
              tabular
              color={mine ? textOn(color, theme) : theme.muted}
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
