import DateTimePicker from '@react-native-community/datetimepicker'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { addDays } from '@capi/shared/days'
import {
  dayNumber,
  fromLocalDate,
  longDay,
  toLocalDate,
  weekdayLetter,
} from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Card } from './Card'

/** The day: a week at a glance, or the iPhone's own calendar. */
export function WeekCard({
  value,
  today,
  onChange,
}: {
  value: string
  today: string
  onChange: (day: string) => void
}) {
  const theme = useTheme()
  const [end, setEnd] = useState(today)
  const [picking, setPicking] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6))

  function turn(weeks: number) {
    haptic.key()
    const next = addDays(end, weeks * 7)
    setEnd(next > today ? today : next)
  }
  /** A day of the calendar, and the week that holds it. */
  function pick(day: string) {
    if (day === value) return
    haptic.choice()
    onChange(day)
    let last = today
    while (addDays(last, -6) > day) last = addDays(last, -7)
    setEnd(last)
  }

  return (
    <Card style={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T weight={600} style={{ flex: 1, paddingLeft: 8 }} numberOfLines={1}>
          {longDay(value)}
        </T>
        {!picking && (
          <>
            <Key
              label="Semaine d’avant"
              icon={ChevronLeft}
              onPress={() => turn(-1)}
            />
            <Key
              label="Semaine d’après"
              icon={ChevronRight}
              disabled={end >= today}
              onPress={() => turn(1)}
            />
          </>
        )}
        <Key
          label={picking ? 'Fermer le calendrier' : 'Calendrier'}
          icon={picking ? X : CalendarDays}
          tinted
          onPress={() => {
            haptic.key()
            setPicking(!picking)
          }}
        />
      </View>
      {picking && Platform.OS !== 'web' ? (
        <DateTimePicker
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          locale="fr-FR"
          accentColor={theme.primary}
          themeVariant={theme.dark ? 'dark' : 'light'}
          value={toLocalDate(value)}
          maximumDate={toLocalDate(today)}
          onChange={(event, date) => {
            if (Platform.OS === 'android') setPicking(false)
            if (event.type === 'set' && date) pick(fromLocalDate(date))
          }}
        />
      ) : (
        <View style={{ flexDirection: 'row', paddingTop: 8 }}>
          {days.map((day) => {
            const chosen = day === value
            return (
              <Press
                key={day}
                sink={0.88}
                accessibilityRole="radio"
                accessibilityLabel={longDay(day)}
                accessibilityState={{ checked: chosen }}
                onPress={() => pick(day)}
                style={{ flex: 1, alignItems: 'center', gap: 6 }}
              >
                <T
                  size={14}
                  weight={600}
                  color={chosen ? theme.primary : theme.panelMuted}
                >
                  {weekdayLetter(day)}
                </T>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: chosen ? theme.primary : 'transparent',
                  }}
                >
                  <T
                    weight={700}
                    color={chosen ? theme.onPrimary : theme.foreground}
                  >
                    {dayNumber(day)}
                  </T>
                </View>
              </Press>
            )
          })}
        </View>
      )}
    </Card>
  )
}

function Key({
  label,
  icon: Icon,
  onPress,
  disabled = false,
  tinted = false,
}: {
  label: string
  icon: LucideIcon
  onPress: () => void
  disabled?: boolean
  tinted?: boolean
}) {
  const theme = useTheme()
  return (
    <Press
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : 1,
        backgroundColor: tinted
          ? pale(theme.primary, theme.panelCard, theme)
          : 'transparent',
      }}
    >
      <Icon size={22} color={tinted ? theme.primary : theme.foreground} />
    </Press>
  )
}
