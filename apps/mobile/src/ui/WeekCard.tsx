import DateTimePicker from '@react-native-community/datetimepicker'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react-native'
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
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/** The last day of the week that holds `day`: weeks end on today's weekday. */
function weekEnd(day: string, today: string): string {
  let last = today
  while (addDays(last, -6) > day) last = addDays(last, -7)
  return last
}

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
  const [end, setEnd] = useState(() => weekEnd(value, today))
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
    setEnd(weekEnd(day, today))
  }

  return (
    <Card style={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T weight={600} style={{ flex: 1, paddingLeft: 8 }} numberOfLines={1}>
          {longDay(value)}
        </T>
        {!picking && (
          <>
            <RoundKey
              label="Semaine d’avant"
              icon={ChevronLeft}
              onPress={() => turn(-1)}
            />
            <RoundKey
              label="Semaine d’après"
              icon={ChevronRight}
              disabled={end >= today}
              onPress={() => turn(1)}
            />
          </>
        )}
        <RoundKey
          label={picking ? 'Fermer le calendrier' : 'Calendrier'}
          icon={picking ? X : CalendarDays}
          kind="band"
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
