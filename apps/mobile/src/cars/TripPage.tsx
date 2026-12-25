import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  habitValid,
  parseKm,
  TIMES_MAX,
  TOLL_MAX_CENTS,
  usualCar,
} from '@capi/shared/fuel'
import { Car, Route, User, UserRound } from 'lucide-react-native'
import { useState } from 'react'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { FirstPage, Hint } from '#/settle/Parts'
import type { Act } from '#/settle/act'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { TextRow } from '#/ui/SettingRow'
import { UnitField } from './Fields'
import { addHabit, removeHabit, updateHabit } from './queries'
import { SaveKeys } from './SaveKeys'
import { RouteKm } from './RouteKm'
import { Stepper } from './Stepper'

const NAME_MAX = 60
const SAID = {
  added: 'Trajet ajouté',
  saved: 'Trajet modifié',
  removed: 'Trajet supprimé',
}

/** A trip's toll typed in euros (#1125): empty is none. */
function useToll(initial: number | null) {
  const [text, setText] = useState(initial ? centsToInput(initial) : '')
  const cents = text.trim() === '' ? null : parseEurosToCents(text)
  const valid =
    text.trim() === '' || (cents !== null && cents <= TOLL_MAX_CENTS)
  return { text, setText, cents, valid }
}

/**
 * A habitual trip (#964), in the order it is told: its name; who makes it
 * and in which car; where it goes, so how far; how often and what it costs
 * on the way. A new one without `habit`.
 */
export function TripPage({
  share,
  habit,
  act,
}: {
  share: FuelShareDto
  habit: HabitDto | null
  act: Act
}) {
  const theme = useTheme()
  const [name, setName] = useState(habit?.name ?? '')
  const [driver, setDriver] = useState<FuelDriver>(habit?.driver ?? 'me')
  const [carId, setCarId] = useState(habit?.carId ?? usualCar(share.cars, 'me'))
  const [km, setKm] = useState(habit ? String(habit.km) : '')
  const [times, setTimes] = useState(habit?.timesPerMonth ?? 4)
  const toll = useToll(habit?.tollCents ?? null)
  const distance = parseKm(km)
  const valid = habitValid({ name, carId, km: distance ?? 0 }) && toll.valid
  const save = () => {
    const body = {
      name: name.trim(),
      driver,
      carId,
      km: distance ?? 0,
      timesPerMonth: times,
      tollCents: toll.cents || null,
    }
    return habit ? updateHabit(habit.id, body) : addHabit(share.id, body)
  }
  return (
    <FirstPage title={habit ? habit.name : 'Nouveau trajet'}>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <TextRow
          icon={Route}
          color={theme.primary}
          label="Nom"
          value={name}
          maxLength={NAME_MAX}
          onChange={setName}
        />
      </Card>
      <Hint>Qui</Hint>
      <ChoiceTiles
        options={[
          { value: 'me', label: 'Moi', icon: User },
          { value: 'contact', label: share.contactName, icon: UserRound },
        ]}
        value={driver}
        onChange={(value) => {
          setDriver(value)
          // A new trip follows its driver to their car.
          if (!habit) setCarId(usualCar(share.cars, value))
        }}
      />
      {share.cars.length > 1 && (
        <ChoiceTiles
          options={share.cars.map((car) => ({
            value: car.id,
            label: car.name,
            icon: Car,
          }))}
          value={carId}
          onChange={setCarId}
        />
      )}
      <Hint>Trajet</Hint>
      <RouteKm km={km} wrong={km !== '' && distance === null} onKm={setKm} />
      <Hint>Chaque mois</Hint>
      <Stepper
        label="Fois par mois"
        value={`× ${times}`}
        unit=" /mois"
        less={times > 0 ? 'Une fois de moins' : null}
        more={times < TIMES_MAX ? 'Une fois de plus' : null}
        onLess={() => setTimes(Math.max(0, times - 1))}
        onMore={() => setTimes(Math.min(TIMES_MAX, times + 1))}
      />
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <UnitField
          label="Péage"
          unit="€"
          placeholder="0"
          value={toll.text}
          wrong={!toll.valid}
          onChange={toll.setText}
        />
      </Card>
      <SaveKeys
        act={act}
        valid={valid}
        save={save}
        remove={habit ? () => removeHabit(habit.id) : null}
        said={SAID}
      />
    </FirstPage>
  )
}
