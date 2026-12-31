import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { formatMonth } from '@capi/shared/calendar'
import { monthsOf, yearOf } from '#/lib/months'
import { Button } from './Button'
import { RoundKey } from './RoundKey'
import { T } from './T'
import { YearCalendar } from './YearCalendar'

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
  /** Only the months of `withData` can be picked (« Les comptes »). */
  strict?: boolean
  onPick: (month: string) => void
  /** « Toute l’année », on the pages that have one. */
  onYear?: (year: number) => void
  /** « Toutes les dates », on a list that can show them all. */
  onAll?: () => void
}

/** A year of months between ‹ ›, the shortcuts under the thumb. */
export function MonthPicker({
  month,
  year: shown,
  current,
  max,
  firstYear,
  withData,
  strict = false,
  onPick,
  onYear,
  onAll,
}: MonthPickerProps) {
  const [year, setYear] = useState(
    month ? yearOf(month) : (shown ?? yearOf(max)),
  )
  const turn = (by: number) => {
    haptic.key()
    setYear(year + by)
  }
  const now = strict || max < current ? max : current
  return (
    <View style={{ gap: 18 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <RoundKey
          kind="band"
          label="Année précédente"
          icon={ChevronLeft}
          disabled={year <= firstYear}
          onPress={() => turn(-1)}
        />
        <T size={40} weight="figure" tabular accessibilityLiveRegion="polite">
          {String(year)}
        </T>
        <RoundKey
          kind="band"
          label="Année suivante"
          icon={ChevronRight}
          disabled={year >= yearOf(max)}
          onPress={() => turn(1)}
        />
      </View>
      <YearCalendar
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
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {onYear && (
          <View style={{ flex: 1 }}>
            <Button
              kind="quiet"
              label="Toute l’année"
              onPress={() => {
                haptic.choice()
                onYear(year)
              }}
            />
          </View>
        )}
        {onAll && (
          <View style={{ flex: 1 }}>
            <Button
              kind="quiet"
              label="Toutes les dates"
              onPress={() => {
                haptic.choice()
                onAll()
              }}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            label={now === current ? 'Ce mois' : 'Dernier mois'}
            onPress={() => {
              haptic.choice()
              onPick(now)
            }}
          />
        </View>
      </View>
    </View>
  )
}
