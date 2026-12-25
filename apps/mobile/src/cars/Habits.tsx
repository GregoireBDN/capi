import { habitKm, kmText, TIMES_MAX } from '@capi/shared/fuel'
import { Car, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { FuelShareDto, HabitDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { change } from './change'
import { openTrip } from './open'
import { updateHabit } from './queries'
import { Stepper } from './Stepper'
import { Who, whoName } from './Who'

/**
 * « Au km » (#964): no bar (the owner, 2026-12-13). For each of the two,
 * their disc and their km a month as one figure, then their habitual trips
 * as white cards: name, km of one trip and the car when it is not theirs;
 * under it « × N /mois », changed in place with − and +. A tap on the name
 * opens the trip.
 */
export function Habits({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const name = share.contactName
  return (
    <View style={{ gap: 22 }}>
      {(['me', 'contact'] as const).map((driver) => (
        <View key={driver} style={{ gap: 12 }}>
          <View style={{ gap: 13, flexDirection: 'row', alignItems: 'center' }}>
            <Who driver={driver} name={name} />
            <T numberOfLines={1} style={{ flex: 1 }}>
              {whoName(driver, name)}
            </T>
            <T
              weight={600}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {kmText(habitKm(share.habits, driver))}
              <T size={15.5} color={theme.muted}>
                {' '}
                /mois
              </T>
            </T>
          </View>
          {share.habits
            .filter((habit) => habit.driver === driver)
            .map((habit) => (
              <TripCard key={habit.id} habit={habit} share={share} />
            ))}
        </View>
      ))}
      <Button
        kind="quiet"
        icon={Plus}
        label="Ajouter un trajet"
        disabled={share.cars.length === 0}
        onPress={() => openTrip(share.id)}
      />
    </View>
  )
}

/** A trip: its name and km (a tap: its panel), « × N » changed in place. */
function TripCard({ habit, share }: { habit: HabitDto; share: FuelShareDto }) {
  const theme = useTheme()
  const [times, setTimes] = useState(habit.timesPerMonth)
  const car = share.cars.find((row) => row.id === habit.carId)
  const other = car && car.driver !== habit.driver ? car : null
  const set = (value: number) => {
    setTimes(value)
    void change(
      () => updateHabit(habit.id, { timesPerMonth: value }),
      () => setTimes(habit.timesPerMonth),
    )
  }
  return (
    <Card style={{ padding: 12, gap: 10 }}>
      <Press
        sink={0.98}
        accessibilityLabel={`${habit.name}, ${kmText(habit.km)}${other ? `, en ${other.name}` : ''}`}
        onPress={() => openTrip(share.id, habit.id)}
        style={{
          minHeight: 44,
          gap: 10,
          paddingHorizontal: 4,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
          {habit.name}
        </T>
        {other && (
          <>
            <Car size={16} color={theme.muted} />
            <T
              size={16}
              color={theme.muted}
              numberOfLines={1}
              style={{ maxWidth: 110 }}
            >
              {other.name}
            </T>
          </>
        )}
        <T size={16} tabular color={theme.muted} numberOfLines={1}>
          {kmText(habit.km)}
        </T>
      </Press>
      <Stepper
        label="Fois par mois"
        value={`× ${times}`}
        unit=" /mois"
        less={times > 0 ? 'Une fois de moins' : null}
        more={times < TIMES_MAX ? 'Une fois de plus' : null}
        onLess={() => set(Math.max(0, times - 1))}
        onMore={() => set(Math.min(TIMES_MAX, times + 1))}
      />
    </Card>
  )
}
