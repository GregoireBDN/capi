import { currentDay } from '@capi/shared/calendar'
import { kmText, parseKm, tripDay } from '@capi/shared/fuel'
import { CalendarDays, Car, Plus, Route } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { DayRow } from '#/accounts/editor/DayRow'
import type { FuelDriver, FuelShareDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { DetailPage } from '#/operations/DetailPage'
import { contactPart } from '#/owed/PersonDisc'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { change } from './change'
import { UnitField } from './Fields'
import { addAway, addExtraTrip, addTrip } from './queries'
import { Who, whoName } from './Who'

interface FormProps {
  share: FuelShareDto
  /** `YYYY-MM` */
  month: string
  /** Back to the month, saved or not. */
  onBack: () => void
}

const BACK = 'Retour au mois'

/** Saves a note of the month, then turns back to it. */
function useNote(onBack: () => void) {
  const [busy, setBusy] = useState(false)
  const note = async (run: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    const saved = await change(run)
    setBusy(false)
    if (!saved) return
    haptic.done()
    onBack()
  }
  return { busy, note }
}

/** « J’ai pris l’autre voiture »: which car, how far, which day. */
export function OtherCarPage({ share, month, onBack }: FormProps) {
  const theme = useTheme()
  const { busy, note } = useNote(onBack)
  const last = tripDay(month, currentDay())
  const [carId, setCarId] = useState(share.cars.at(0)?.id ?? '')
  const [km, setKm] = useState('')
  const [tripOn, setTripOn] = useState(last)
  const distance = parseKm(km)
  return (
    <DetailPage title="J’ai pris l’autre voiture" back={BACK} onBack={onBack}>
      <ChoiceTiles
        options={share.cars.map((car) => ({
          value: car.id,
          label: car.name,
          icon: Car,
          color: car.driver === 'me' ? theme.primary : contactPart(theme),
        }))}
        value={carId}
        onChange={setCarId}
      />
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <UnitField
          label="Distance"
          unit="km"
          whole
          maxLength={4}
          value={km}
          wrong={km !== '' && distance === null}
          onChange={(text) => setKm(text.replace(/\D/g, ''))}
        />
        <DayRow
          icon={CalendarDays}
          color={theme.primary}
          label="Jour"
          value={tripOn}
          today={last}
          from={`${month}-01`}
          until={last}
          onChange={setTripOn}
        />
      </Card>
      <Button
        label="Ajouter"
        busy={busy}
        disabled={carId === '' || distance === null}
        onPress={() =>
          void note(() =>
            addTrip(share.id, { carId, km: distance ?? 0, tripOn }),
          )
        }
      />
    </DetailPage>
  )
}

/**
 * « Un trajet de plus »: a habitual trip made once more this month. Its
 * car by default; the other one picked on top. A tap on the trip adds it.
 */
export function ExtraTripPage({ share, month, onBack }: FormProps) {
  const theme = useTheme()
  const { busy, note } = useNote(onBack)
  const [car, setCar] = useState('usual')
  return (
    <DetailPage title="Un trajet de plus" back={BACK} onBack={onBack}>
      <ChoiceTiles
        options={[
          { value: 'usual', label: 'Habituelle', icon: Route },
          ...share.cars.map((row) => ({
            value: row.id,
            label: row.name,
            icon: Car,
          })),
        ]}
        value={car}
        onChange={setCar}
      />
      <Card style={{ padding: 7, gap: 3 }}>
        {share.habits.map((habit) => (
          <Press
            key={habit.id}
            sink={0.98}
            disabled={busy}
            accessibilityLabel={`Ajouter ${habit.name}, ${kmText(habit.km)}`}
            onPress={() =>
              void note(() =>
                addExtraTrip(share.id, {
                  habitId: habit.id,
                  month,
                  carId: car === 'usual' ? null : car,
                }),
              )
            }
            style={{
              minHeight: 58,
              borderRadius: radii.control,
              paddingHorizontal: 9,
              gap: 13,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Who driver={habit.driver} name={share.contactName} />
            <T size={18} numberOfLines={1} style={{ flex: 1 }}>
              {habit.name}
            </T>
            <T size={16} tabular color={theme.muted} numberOfLines={1}>
              {kmText(habit.km)}
            </T>
            <Plus size={20} color={theme.primary} />
          </Press>
        ))}
      </Card>
    </DetailPage>
  )
}

/** « Sans voiture » this month: a tap on who. */
export function AwayPage({ share, month, onBack }: FormProps) {
  const theme = useTheme()
  const { busy, note } = useNote(onBack)
  return (
    <DetailPage title="Sans voiture" back={BACK} onBack={onBack}>
      <View style={{ gap: 8, flexDirection: 'row' }}>
        {(['me', 'contact'] as const).map((driver: FuelDriver) => (
          <Press
            key={driver}
            disabled={busy}
            accessibilityLabel={`${whoName(driver, share.contactName)}, sans voiture ce mois`}
            onPress={() =>
              void note(() => addAway(share.id, { month, driver }))
            }
            style={{
              flex: 1,
              minHeight: 104,
              borderRadius: radii.control,
              padding: 10,
              gap: 9,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.control,
            }}
          >
            <Who driver={driver} name={share.contactName} size={40} />
            <T size={17} numberOfLines={1}>
              {whoName(driver, share.contactName)}
            </T>
          </Press>
        ))}
      </View>
    </DetailPage>
  )
}
