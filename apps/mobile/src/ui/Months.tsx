import { useState } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { formatMonth } from '@capi/shared/calendar'
import { monthShortcuts } from '@capi/shared/month-picker'
import { monthsOf, yearOf } from '#/lib/months'
import { Button } from './Button'
import { Card } from './Card'
import { YearCalendar } from './YearCalendar'
import { YearTurn } from './YearTurn'

export interface MonthPickerProps {
  /** The month shown; null when a whole year is. */
  month: string | null
  /** The year it opens on, without a month. */
  year?: number
  /** The month of today. */
  current: string
  max: string
  /** The first year with something in it. */
  firstYear: number
  /** The months that hold something; the others are faint. */
  withData: ReadonlySet<string>
  /** The month the data stops in (« Dernières données »). */
  dataMonth?: string
  /** Only the months of `withData` can be picked (« Les comptes »). */
  strict?: boolean
  onPick: (month: string) => void
  /** « Toute l’année », on the pages that have one. */
  onYear?: (year: number) => void
  /** « Toutes les dates », on a list that can show them all. */
  onAll?: () => void
}

/** A year and its ‹ ›, its months, the shortcuts under the thumb. */
export function MonthPicker({
  month,
  year: shown,
  current,
  max,
  firstYear,
  withData,
  dataMonth,
  strict = false,
  onPick,
  onYear,
  onAll,
}: MonthPickerProps) {
  const [year, setYear] = useState(
    month ? yearOf(month) : (shown ?? yearOf(dataMonth ?? max)),
  )
  return (
    <View style={{ gap: 18 }}>
      <YearTurn
        year={year}
        first={Math.min(firstYear, year)}
        last={yearOf(max)}
        onChange={setYear}
      />
      <Card style={{ paddingHorizontal: 8, paddingVertical: 10 }}>
        <YearCalendar
          plain
          months={monthsOf(year).map((own) => ({
            month: own,
            label: formatMonth(own),
            empty: own > max || (own <= current && !withData.has(own)),
            current: own === current,
            chosen: own === month,
            disabled: own > max || (strict && !withData.has(own)),
            onPress: () => onPick(own),
          }))}
        />
      </Card>
      <Shortcuts
        keys={[
          onYear && {
            label: 'Toute l’année',
            chosen: !month && year === shown,
            onPress: () => onYear(year),
          },
          ...monthShortcuts({ max, current, dataMonth }).map((one) => ({
            label: one.label,
            chosen: false,
            onPress: () => onPick(one.month),
          })),
          onAll && {
            label: 'Toutes les dates',
            chosen: !month,
            onPress: onAll,
          },
        ].filter((one) => one !== undefined)}
      />
    </View>
  )
}

interface Shortcut {
  label: string
  /** It is what the page shows: filled, as the month chosen. */
  chosen: boolean
  onPress: () => void
}

/** Under the thumb, as many a line as their words let, filling it. */
function Shortcuts({ keys }: { keys: Shortcut[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {keys.map(({ label, chosen, onPress }) => (
        <View key={label} style={{ flexGrow: 1 }}>
          <Button
            kind={chosen ? 'solid' : 'quiet'}
            label={label}
            onPress={() => {
              haptic.choice()
              onPress()
            }}
          />
        </View>
      ))}
    </View>
  )
}
