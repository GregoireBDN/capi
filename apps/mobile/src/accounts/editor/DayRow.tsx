import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { formatCalendarDate } from '@capi/shared/money'
import { DayGrid } from '#/ui/DayGrid'
import { ValueRow } from '#/ui/SettingRow'
import { TextLink } from '#/ui/TextLink'

/** The card's room beside its lines, given to the days on a narrow phone. */
const ROW_ROOM = 14

/**
 * A day chosen on the calendar, which opens under its line:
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
  const { width } = useWindowDimensions()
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
      {open && (
        <View style={{ marginHorizontal: width < 360 ? -ROW_ROOM : 0 }}>
          <DayGrid
            value={value}
            today={today}
            min={from}
            max={until}
            onPick={onChange}
          />
        </View>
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
