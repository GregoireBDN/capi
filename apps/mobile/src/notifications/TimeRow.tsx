import DateTimePicker from '@react-native-community/datetimepicker'
import { hourLabel } from '@capi/shared/notifications'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Platform, View } from 'react-native'
import { Stepper } from '#/cars/Stepper'
import { useTheme } from '#/lib/theme'
import { ValueRow } from '#/ui/SettingRow'

const DAY = 24 * 60
/** A browser has no wheel: half an hour a tap. */
const STEP = 30

/**
 * A time of the day, in minutes after midnight: its line says « 21 h », a
 * tap opens the iPhone's own wheel under it. Shown as it turns, saved as it
 * stops; `refuse` is a time it may not take (quiet hours need two).
 */
export function TimeRow({
  icon,
  color,
  label,
  minute,
  refuse,
  onChange,
}: {
  icon: LucideIcon
  color: string
  label: string
  minute: number
  refuse?: number
  onChange: (minute: number) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  // Kept here so the wheel does not jump back while the save is on its way.
  const [shown, setShown] = useState(minute)
  useEffect(() => setShown(minute), [minute])
  const set = (next: number) => {
    const wrapped = ((next % DAY) + DAY) % DAY
    if (wrapped === refuse) return setShown(minute)
    setShown(wrapped)
    if (wrapped !== minute) onChange(wrapped)
  }
  const at = new Date()
  at.setHours(Math.floor(shown / 60), shown % 60, 0, 0)
  return (
    <View>
      <ValueRow
        icon={icon}
        color={color}
        label={label}
        value={hourLabel(shown)}
        onPress={() => setOpen(!open)}
      />
      {open && Platform.OS !== 'web' && (
        <DateTimePicker
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          locale="fr-FR"
          is24Hour
          minuteInterval={5}
          accentColor={theme.primary}
          themeVariant={theme.dark ? 'dark' : 'light'}
          value={at}
          onChange={(event, date) => {
            if (Platform.OS === 'android') setOpen(false)
            if (event.type === 'set' && date)
              set(date.getHours() * 60 + date.getMinutes())
          }}
        />
      )}
      {open && Platform.OS === 'web' && (
        <View style={{ paddingBottom: 8 }}>
          <Stepper
            label={label}
            value={hourLabel(shown)}
            less="Une demi-heure plus tôt"
            more="Une demi-heure plus tard"
            onLess={() => set(shown - STEP)}
            onMore={() => set(shown + STEP)}
          />
        </View>
      )}
    </View>
  )
}
