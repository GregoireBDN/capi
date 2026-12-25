import { parseCostPerKm, parseWearPerKm, perKmInput } from '@capi/shared/fuel'
import { Car, User, UserRound } from 'lucide-react-native'
import { useState } from 'react'
import type { CarDto, FuelDriver, FuelShareDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { FirstPage } from '#/settle/Parts'
import type { Act } from '#/settle/act'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { TextRow } from '#/ui/SettingRow'
import { UnitField } from './Fields'
import { addCar, removeCar, updateCar } from './queries'
import { SaveKeys } from './SaveKeys'

const NAME_MAX = 60
const SAID = {
  added: 'Voiture ajoutée',
  saved: 'Voiture modifiée',
  removed: 'Voiture supprimée',
}

/** A per-km figure typed in cts/km: empty is none. */
function usePerKm(
  initial: number | null,
  parse: (text: string) => number | null,
) {
  const [text, setText] = useState(perKmInput(initial))
  const value = text.trim() === '' ? null : parse(text)
  return { text, setText, value, valid: text.trim() === '' || value !== null }
}

/**
 * A car of the fuel share (#963): its name, who usually drives it, what a
 * km costs (for a trip in the other's car) and, « Au km », what it wears
 * (#1125). A new one without `car`.
 */
export function CarPage({
  share,
  car,
  act,
}: {
  share: FuelShareDto
  car: CarDto | null
  act: Act
}) {
  const theme = useTheme()
  const [name, setName] = useState(car?.name ?? '')
  const [driver, setDriver] = useState<FuelDriver>(car?.driver ?? 'me')
  const cost = usePerKm(car?.costPerKm ?? null, parseCostPerKm)
  const wear = usePerKm(car?.wearPerKm ?? null, parseWearPerKm)
  const valid = name.trim() !== '' && cost.valid && wear.valid
  const save = () => {
    const body = {
      name: name.trim(),
      driver,
      costPerKm: cost.value,
      wearPerKm: wear.value,
    }
    return car ? updateCar(car.id, body) : addCar(share.id, body)
  }
  return (
    <FirstPage title={car ? car.name : 'Nouvelle voiture'}>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <TextRow
          icon={Car}
          color={theme.primary}
          label="Nom"
          value={name}
          maxLength={NAME_MAX}
          onChange={setName}
        />
      </Card>
      <ChoiceTiles
        options={[
          { value: 'me', label: 'Moi', icon: User },
          {
            value: 'contact',
            label: share.contactName,
            icon: UserRound,
            color: theme.amber,
          },
        ]}
        value={driver}
        onChange={setDriver}
      />
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <UnitField
          label="Coût"
          unit="cts/km"
          placeholder="9"
          value={cost.text}
          wrong={!cost.valid}
          onChange={cost.setText}
        />
        {share.mode === 'per_km' && (
          <UnitField
            label="Usure"
            unit="cts/km"
            placeholder="0"
            value={wear.text}
            wrong={!wear.valid}
            onChange={wear.setText}
          />
        )}
      </Card>
      <SaveKeys
        act={act}
        valid={valid}
        save={save}
        remove={car ? () => removeCar(car.id) : null}
        said={SAID}
      />
    </FirstPage>
  )
}
