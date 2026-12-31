import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useContext, useState } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { formatMonth, formatShortMonth, shiftMonth } from '@capi/shared/calendar'
import { monthsOf, yearOf } from '#/lib/months'
import { Button } from './Button'
import { Press } from './Press'
import { RoundKey } from './RoundKey'
import { T, TIGHT_TEXT } from './T'
import { InHeader, TurnLine } from './TurnLine'
import { YearCalendar } from './YearCalendar'

/** ‹ the month ›: its name opens the picker. Small in a page's header. */
export function MonthBar({
  month,
  max,
  onChange,
  onOpen,
}: {
  /** A month, or null when the page shows every date. */
  month: string | null
  /** The last month that can be reached. */
  max: string
  onChange: (month: string) => void
  onOpen: () => void
}) {
  const name = month ? formatMonth(month) : 'Toutes les dates'
  const turn = (by: number) => {
    if (!month) return
    haptic.key()
    onChange(shiftMonth(month, by))
  }
  // In a page's header: one small line under its title.
  if (useContext(InHeader))
    return (
      <TurnLine
        name={name}
        short={month ? formatShortMonth(month) : undefined}
        label={`${name}, choisir un mois`}
        onOpen={onOpen}
        before={{
          label: 'Mois précédent',
          disabled: !month,
          onPress: () => turn(-1),
        }}
        after={{
          label: 'Mois suivant',
          disabled: !month || month >= max,
          onPress: () => turn(1),
        }}
      />
    )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <RoundKey
        kind="band"
        label="Mois précédent"
        icon={ChevronLeft}
        disabled={!month}
        onPress={() => turn(-1)}
      />
      <Press
        sink={0.97}
        accessibilityLabel={`${name}, choisir un mois`}
        onPress={onOpen}
        style={{
          flex: 1,
          minHeight: 44,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T
          size={22}
          weight={600}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {name}
        </T>
      </Press>
      <RoundKey
        kind="band"
        label="Mois suivant"
        icon={ChevronRight}
        disabled={!month || month >= max}
        onPress={() => turn(1)}
      />
    </View>
  )
}

export interface MonthPickerProps {
  /** The month shown; null when a whole year is. */
  month: string | null
  /** The month of today. */
  current: string
  max: string
  /** The first year with something in it. */
  firstYear: number
  /** The months that hold something; the others are faint. */
  withData: ReadonlySet<string>
  onPick: (month: string) => void
  /** « Toute l’année », on the pages that have one. */
  onYear?: (year: number) => void
  /** « Toutes les dates », on a list that can show them all. */
  onAll?: () => void
}

/** A year of months between ‹ ›, the shortcuts under the thumb. */
export function MonthPicker({
  month,
  current,
  max,
  firstYear,
  withData,
  onPick,
  onYear,
  onAll,
}: MonthPickerProps) {
  const [year, setYear] = useState(yearOf(month ?? max))
  const turn = (by: number) => {
    haptic.key()
    setYear(year + by)
  }
  const now = max < current ? max : current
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
          disabled: own > max,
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
