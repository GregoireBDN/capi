import { habitKm, kmText } from '@capi/shared/fuel'
import { ChevronRight, MapPin, Plus } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { FuelShareDto, HabitDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openTrip } from './open'
import { LINE, Tile } from './Tile'
import { Who, whoName } from './Who'

/**
 * Trajets habituels (« Au km », #964; the owner's « Une ligne par trajet »,
 * 2026-12-30, #1818, the web's page): for each of the two, their disc,
 * their name and their km a month, then their trips as the lines of one
 * card: a tile, the name, the km of one trip (and the car when it is not
 * theirs) under it, « × N /mois » at the end. A tap opens the trip, where
 * the times are changed.
 */
export function Habits({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const name = share.contactName
  return (
    <View style={{ gap: 20 }}>
      {(['me', 'contact'] as const).map((driver) => {
        const habits = share.habits.filter((habit) => habit.driver === driver)
        return (
          <View key={driver} style={{ gap: 10 }}>
            <View
              style={{
                gap: 11,
                paddingHorizontal: 5,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Who driver={driver} name={name} size={30} />
              <T
                size={20}
                weight={700}
                accessibilityRole="header"
                numberOfLines={1}
                style={{ flex: 1 }}
              >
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
            {habits.length > 0 && (
              <Card style={{ padding: 4, gap: 2 }}>
                {habits.map((habit) => (
                  <TripRow key={habit.id} habit={habit} share={share} />
                ))}
              </Card>
            )}
          </View>
        )
      })}
      <Press
        sink={0.98}
        accessibilityLabel="Ajouter un trajet"
        accessibilityState={{ disabled: share.cars.length === 0 }}
        disabled={share.cars.length === 0}
        onPress={() => openTrip(share.id)}
        style={{
          height: 50,
          gap: 8,
          borderRadius: 25,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: share.cars.length === 0 ? 0.4 : 1,
          backgroundColor: theme.band,
        }}
      >
        <Plus size={19} color={theme.primary} strokeWidth={2.6} />
        <T weight={600} color={theme.primary}>
          Ajouter un trajet
        </T>
      </Press>
    </View>
  )
}

/** A trip: its name, its km (and another's car) under it, « × N /mois ». */
function TripRow({ habit, share }: { habit: HabitDto; share: FuelShareDto }) {
  const theme = useTheme()
  const car = share.cars.find((row) => row.id === habit.carId)
  const other = car && car.driver !== habit.driver ? car : null
  const narrow = useWindowDimensions().width < 360
  const under = `${kmText(habit.km)}${other ? ` · ${other.name}` : ''}`
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${habit.name}, ${under}, ${habit.timesPerMonth} fois par mois`}
      onPress={() => openTrip(share.id, habit.id)}
      style={[LINE, { minHeight: 62 }]}
    >
      <Tile icon={MapPin} color={theme.chart3} />
      <View style={{ flex: 1, gap: 1 }}>
        <T weight={500} numberOfLines={2}>
          {habit.name}
        </T>
        <T size={15.5} tabular color={theme.muted} numberOfLines={1}>
          {under}
        </T>
      </View>
      <T
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        × {habit.timesPerMonth}
        {/* On the narrowest phones the person's line already says « /mois ». */}
        {!narrow && (
          <T size={15.5} color={theme.muted}>
            {' '}
            /mois
          </T>
        )}
      </T>
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}
