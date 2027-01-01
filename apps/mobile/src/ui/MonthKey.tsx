import { ChevronDown } from 'lucide-react-native'
import { createContext, useContext } from 'react'
import { formatMonth } from '@capi/shared/calendar'
import { shortMonthTitle } from '@capi/shared/month-picker'
import { useTheme } from '#/lib/theme'
import { askMonth } from './ask-month'
import type { MonthPickerProps } from './Months'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/**
 * How a page's header draws the month or the year under its title: `whole`;
 * once the page has moved its `name` smaller, `short` on a narrow phone.
 * All open the picker.
 */
export const InHeader = createContext<false | 'whole' | 'name' | 'short'>(false)

/**
 * « Décembre 2026 ⌄ » in plain blue words, which open the picker: the one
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
  const short = said || !month ? name : shortMonthTitle(month)
  const theme = useTheme()
  const shape = useContext(InHeader)
  const small = shape === 'name' || shape === 'short'
  return (
    <Press
      sink={0.97}
      hitSlop={
        // Up over the title, which it is the month of: 44 in all.
        small
          ? { top: 20, bottom: 8, left: 4, right: 12 }
          : { top: 11, bottom: 11, left: 8, right: 8 }
      }
      accessibilityLabel={`${name}, choisir un mois${onYear ? ' ou l’année' : ''}`}
      onPress={() => askMonth(picker)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: small ? 3 : 4,
      }}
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
