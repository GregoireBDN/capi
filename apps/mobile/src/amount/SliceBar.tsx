import type { FigureSlice } from '@capi/shared/figure-bar'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { PALE, textOn, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'
import { BAR_AROUND, BAR_HEIGHT } from './FigureBar'

const INNER = 12
/** In a panel, or on a page as Budget's rows (`row`). */
const PANEL = { height: BAR_HEIGHT, end: 18 } as const
const ROW = { height: 36, end: 13 } as const
const TEXT = 16
const PADDING = 7
/** A character's width at most, in em. */
const CHARACTER = 0.55
/** A slice without words is still seen. */
const THIN = 8
/** Past it the slices come closer. */
const MANY = 8

/** The room of a slice's `mark`, at full size. */
const MARK = 22

const roomOf = (text: string, mark: number) =>
  text ? text.length * TEXT * CHARACTER + 2 * PADDING + mark : THIN

/**
 * A whole cut in slices under a panel's big figure (#1691): a bill between
 * those who share it, a target between what is planned and its margin. Mine
 * is in colour, pale while still to come, `oweColor` for what I owe. `row`: the thinner bar of a page (a person's refund, #1829). The
 * web's `SliceBar`.
 */
export function SliceBar({
  slices,
  color,
  oweColor = color,
  label,
  row = false,
  mark,
}: {
  slices: readonly FigureSlice[]
  color: string
  oweColor?: string
  /** Read out in the slices' place. */
  label: string
  row?: boolean
  /** A small icon before a slice's words, for words of `size` in `color`. */
  mark?: (slice: FigureSlice, size: number, color: string) => ReactNode
}) {
  const theme = useTheme()
  const { height, end } = row ? ROW : PANEL
  const { width } = useWindowDimensions()
  const gap = slices.length > MANY ? 2 : 4
  const room = width - BAR_AROUND - gap * (slices.length - 1)
  const more = mark ? MARK : 0
  const asked = slices.reduce((sum, { text }) => sum + roomOf(text, more), 0)
  // Smaller only when the words do not all hold, on a narrow phone.
  const shrink = Math.min(1, room / asked)
  const ink = ({ mine, pale, owe }: FigureSlice) => {
    if (!mine) return theme.muted
    return pale ? theme.foreground : textOn(owe ? oweColor : color, theme)
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ height, flexDirection: 'row', gap }}
    >
      {slices.map((slice, index) => {
        const { size, text, mine, pale, owe } = slice
        const first = index === 0 ? end : INNER
        const last = index === slices.length - 1 ? end : INNER
        return (
          <View
            key={index}
            style={{
              flexGrow: size,
              flexBasis: 0,
              minWidth: roomOf(text, more) * shrink,
              gap: 5 * shrink,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              borderTopLeftRadius: first,
              borderBottomLeftRadius: first,
              borderTopRightRadius: last,
              borderBottomRightRadius: last,
              overflow: 'hidden',
              backgroundColor: mine ? undefined : theme.track,
            }}
          >
            {mine && (
              <View
                style={{
                  position: 'absolute',
                  inset: 0,
                  opacity: pale ? PALE : 1,
                  backgroundColor: owe ? oweColor : color,
                }}
              />
            )}
            {mark && (
              <View
                style={{
                  gap: 5 * shrink,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                {mark(slice, TEXT * shrink, ink(slice))}
              </View>
            )}
            <T
              size={TEXT * shrink}
              weight={600}
              tabular
              color={ink(slice)}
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
