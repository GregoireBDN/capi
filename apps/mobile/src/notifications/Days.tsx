import {
  DAY_NAMES,
  dayOfMonthLabel,
  LAST_DAY_OF_MONTH,
  repeatLabel,
} from '@capi/shared/notifications'
import { CalendarDays, Check, Repeat } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { Stepper } from '#/cars/Stepper'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * A weekly reminder's days, at least one (#908, « Comme le Réveil »): one
 * line « Répéter · En semaine › » that opens the seven days under it, each
 * with its check.
 */
export function WeekDays({
  days,
  color,
  onChange,
}: {
  /** One bit a day, Monday first. */
  days: number
  color: string
  onChange: (days: number) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View>
      <ValueRow
        icon={Repeat}
        color={color}
        label="Répéter"
        value={repeatLabel(days)}
        onPress={() => setOpen(!open)}
      />
      {open &&
        DAY_NAMES.map((name, i) => {
          const bit = 1 << i
          const on = (days & bit) !== 0
          // At least one day: the last one cannot be turned off.
          const last = on && days === bit
          return (
            <Press
              key={name}
              sink={0.98}
              accessibilityRole="checkbox"
              accessibilityLabel={name}
              accessibilityState={{ checked: on, disabled: last }}
              disabled={last}
              onPress={() => {
                haptic.choice()
                onChange(days ^ bit)
              }}
              style={{
                minHeight: 46,
                paddingLeft: 58,
                paddingRight: 4,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <T size={18} style={{ flex: 1 }}>
                {capital(name)}
              </T>
              {on && <Check size={22} color={theme.primary} />}
            </Press>
          )
        })}
    </View>
  )
}

/** A monthly reminder's day, 1 to 28 (#724): − « Le 3 du mois » +. */
export function MonthDay({
  day,
  color,
  onChange,
}: {
  day: number
  color: string
  onChange: (day: number) => void
}) {
  return (
    <View
      style={{
        minHeight: 56,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={CalendarDays} color={color} />
      <View style={{ flex: 1 }}>
        <Stepper
          label="Jour du mois"
          value={capital(dayOfMonthLabel(day))}
          less={day > 1 ? 'Jour précédent' : null}
          more={day < LAST_DAY_OF_MONTH ? 'Jour suivant' : null}
          onLess={() => onChange(day - 1)}
          onMore={() => onChange(day + 1)}
        />
      </View>
    </View>
  )
}
