import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  habitValid,
  parseKm,
  TIMES_MAX,
  TOLL_MAX_CENTS,
  usualCar,
} from '@capi/shared/fuel'
import { Coins, Minus, Plus, Repeat, Route, Tag } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Hint } from '#/settle/Parts'
import { PanelPage } from '#/ui/PanelPage'
import type { Act } from '#/settle/act'
import { Card } from '#/ui/Card'
import { PanelPages } from '#/ui/PanelPages'
import { RoundKey } from '#/ui/RoundKey'
import { SettingRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { UnitField, WordsField } from './Fields'
import { addHabit, removeHabit, updateHabit } from './queries'
import { SaveKeys } from './SaveKeys'
import { RouteKm } from './RouteKm'
import { DriverPage, DriverRow } from './TripDriver'

const NAME_MAX = 60
const NARROW = 360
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
 * A habitual trip (#964, #1269, the web's panel): one card says who makes
 * it and in which car, a tap turns to the page that chooses them; then its
 * name, km, toll and times a month as labelled rows, and under them the two
 * addresses that work the km out. A new one without `habit`.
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
  const [choosing, setChoosing] = useState(false)
  // On the narrowest phones a label needs the room of what follows it.
  const narrow = useWindowDimensions().width < NARROW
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
    // The row and « Retour » turn the page: no finger slides off a form.
    <PanelPages step={choosing ? 1 : 0} onStep={() => undefined} locked>
      {[
        <PanelPage key="trip" title={habit ? habit.name : 'Nouveau trajet'}>
          <DriverRow
            share={share}
            driver={driver}
            carId={carId}
            onOpen={() => setChoosing(true)}
          />
          <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
            <SettingRow icon={Tag} color={theme.primary}>
              <View style={{ flex: 1 }}>
                <WordsField
                  label="Nom"
                  placeholder="Boulot"
                  value={name}
                  maxLength={NAME_MAX}
                  onChange={setName}
                />
              </View>
            </SettingRow>
            <SettingRow icon={Route} color={theme.chart1}>
              <View style={{ flex: 1 }}>
                <UnitField
                  label="Distance"
                  unit="km"
                  placeholder="30"
                  whole
                  narrow={narrow}
                  maxLength={4}
                  value={km}
                  wrong={km !== '' && distance === null}
                  onChange={(text) => setKm(text.replace(/\D/g, ''))}
                />
              </View>
            </SettingRow>
            <SettingRow icon={Coins} color={theme.warning}>
              <View style={{ flex: 1 }}>
                <UnitField
                  label="Péage"
                  unit="€"
                  placeholder="0"
                  value={toll.text}
                  wrong={!toll.valid}
                  onChange={toll.setText}
                />
              </View>
            </SettingRow>
            {narrow ? (
              <View style={{ minHeight: 56, flexDirection: 'row' }}>
                <TimesKeys times={times} onTimes={setTimes} />
              </View>
            ) : (
              <SettingRow icon={Repeat} color={theme.chart5}>
                <TimesKeys times={times} onTimes={setTimes} />
              </SettingRow>
            )}
          </Card>
          <Hint>Calculer les km</Hint>
          <RouteKm onKm={setKm} />
          <SaveKeys
            act={act}
            valid={valid}
            save={save}
            remove={habit ? () => removeHabit(habit.id) : null}
            said={SAID}
          />
        </PanelPage>,
        <DriverPage
          key="who"
          share={share}
          driver={driver}
          carId={carId}
          onDriver={(value) => {
            setDriver(value)
            // A new trip follows its driver to their car.
            if (!habit) setCarId(usualCar(share.cars, value))
          }}
          onCar={setCarId}
          onBack={() => setChoosing(false)}
        />,
      ]}
    </PanelPages>
  )
}

/** « Fois par mois »: the number, as the rows' values, between − and +. */
function TimesKeys({
  times,
  onTimes,
}: {
  times: number
  onTimes: (times: number) => void
}) {
  const step = (by: number) => () => {
    haptic.key()
    onTimes(Math.min(TIMES_MAX, Math.max(0, times + by)))
  }
  return (
    <View
      accessibilityLabel={`Fois par mois, ${times}`}
      style={{ flex: 1, gap: 6, flexDirection: 'row', alignItems: 'center' }}
    >
      <T size={18} numberOfLines={1} style={{ flex: 1 }}>
        Fois par mois
      </T>
      <RoundKey
        kind="band"
        label="Une fois de moins"
        icon={Minus}
        disabled={times <= 0}
        onPress={step(-1)}
      />
      <T
        size={19}
        weight={600}
        tabular
        style={{ minWidth: 34, textAlign: 'center' }}
      >
        {times}
      </T>
      <RoundKey
        kind="band"
        label="Une fois de plus"
        icon={Plus}
        disabled={times >= TIMES_MAX}
        onPress={step(1)}
      />
    </View>
  )
}
