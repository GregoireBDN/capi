import DateTimePicker from '@react-native-community/datetimepicker'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { formatCalendarDate } from '@capi/shared/money'
import { fromLocalDate, toLocalDate } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { ValueRow } from '#/ui/SettingRow'
import { TextLink } from '#/ui/TextLink'

/**
 * A day chosen on the iPhone's own calendar, which opens under its line:
 * a value's date (today at the latest) or a gift card's last day (from
 * today). `onClear` lets a day that is optional be taken away.
 */
export function DayRow({
  icon,
  color,
  label,
  value,
  none = 'Aucune',
  today,
  from,
  until,
  onChange,
  onClear,
}: {
  icon: LucideIcon
  color: string
  label: string
  /** `YYYY-MM-DD`, or empty. */
  value: string
  /** What the line says without a day. */
  none?: string
  /** Where the calendar opens without a day. */
  today: string
  from?: string
  until?: string
  onChange: (day: string) => void
  onClear?: () => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View>
      <ValueRow
        icon={icon}
        color={color}
        label={label}
        value={value === '' ? none : formatCalendarDate(value)}
        onPress={() => setOpen(!open)}
      />
      {open && Platform.OS !== 'web' && (
        <DateTimePicker
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          locale="fr-FR"
          accentColor={theme.primary}
          themeVariant={theme.dark ? 'dark' : 'light'}
          value={toLocalDate(value || today)}
          minimumDate={from ? toLocalDate(from) : undefined}
          maximumDate={until ? toLocalDate(until) : undefined}
          onChange={(event, date) => {
            if (Platform.OS === 'android') setOpen(false)
            if (event.type === 'set' && date) onChange(fromLocalDate(date))
          }}
        />
      )}
      {open && onClear && value !== '' && (
        <View style={{ alignItems: 'center', paddingBottom: 8 }}>
          <TextLink
            label="Sans date"
            onPress={() => {
              onClear()
              setOpen(false)
            }}
          />
        </View>
      )}
    </View>
  )
}
