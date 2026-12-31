import { ChevronDown } from 'lucide-react-native'
import { createContext, useContext } from 'react'
import { formatMonth, formatShortMonth } from '@capi/shared/calendar'
import { useTheme } from '#/lib/theme'
import { askMonth } from './ask-month'
import type { MonthPickerProps } from './Months'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/**
 * How a page's header draws the month or the year under its title: `whole`,
 * a pale blue key; once the page has moved its `name` alone, `short` on a
 * narrow phone. All open the picker.
 */
export const InHeader = createContext<false | 'whole' | 'name' | 'short'>(false)

const HEIGHT = 28
/** The room a finger gets around the key: 44 points in all. */
const REACH = (44 - HEIGHT) / 2

/**
 * « Décembre 2026 ⌄ » on a pale blue key, which opens the picker: the one
 * way to another month (the owner, 2026-12-31: the ‹ › beside it « ça
 * servira quasiment jamais », everyone touches the month itself). `name` is
 * said instead of the month: a year, « Décembre » in a section's title.
 */
export function MonthKey({
  name: said,
  ...picker
}: MonthPickerProps & { name?: string }) {
  const { month, onYear } = picker
  const name = said ?? (month ? formatMonth(month) : 'Toutes les dates')
  const short = said || !month ? name : formatShortMonth(month)
  const theme = useTheme()
  const shape = useContext(InHeader)
  const small = shape === 'name' || shape === 'short'
  return (
    <Press
      sink={0.97}
      hitSlop={
        // Small, up over the title, which it is the month of: 44 in all.
        small
          ? { top: 20, bottom: 8, left: 4, right: 12 }
          : { top: REACH, bottom: REACH }
      }
      accessibilityLabel={`${name}, choisir un mois${onYear ? ' ou l’année' : ''}`}
      onPress={() => askMonth(picker)}
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 3 },
        !small && {
          gap: 4,
          height: HEIGHT,
          paddingLeft: 12,
          paddingRight: 9,
          borderRadius: HEIGHT / 2,
          alignSelf: 'flex-start',
          backgroundColor: theme.band,
        },
      ]}
    >
      <T
        size={small ? 13.5 : undefined}
        weight={600}
        color={theme.primary}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flexShrink: 1, lineHeight: small ? 17 : undefined }}
      >
        {shape === 'short' ? short : name}
      </T>
      <ChevronDown
        size={small ? 13 : 17}
        color={theme.primary}
        strokeWidth={2.6}
      />
    </Press>
  )
}
