import { View } from 'react-native'
import type { AnswerDay } from '@capi/shared/answer-day'
import { ink, pale, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { DISC } from './entries'

/**
 * The day of an operation in an answer, its mark like a page of a calendar
 * (the owner, 2026-12-30): the month under it when the answer does not say it.
 */
export function DayMark({
  day: { day, month },
  color,
}: {
  day: AnswerDay
  /** The answer's. */
  color: string
}) {
  const theme = useTheme()
  const glyph = ink(color, theme)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: DISC,
        height: DISC,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pale(color, theme.card, theme),
      }}
    >
      <T
        size={month ? 18 : 22}
        weight="figure"
        color={glyph}
        allowFontScaling={false}
        numberOfLines={1}
        style={{ lineHeight: month ? 19 : 25 }}
      >
        {day}
      </T>
      {month && (
        <T
          size={11}
          weight={600}
          color={glyph}
          allowFontScaling={false}
          numberOfLines={1}
          style={{ lineHeight: 13 }}
        >
          {month}
        </T>
      )}
    </View>
  )
}
