import { fillShare, odometerInput, odometerTooLow } from '@capi/shared/fuel'
import { useQuery } from '@tanstack/react-query'
import { CarFront, Gauge } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { FuelShareDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { ApiError, saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { ChoiceTiles } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { change } from './change'
import { UnitField } from './Fields'
import {
  odometerQuery,
  setFillCar,
  setOdometer,
  useFuelMonths,
  useFuelShares,
} from './queries'

/**
 * A fuel fill's rows in the operation's panel: « Voiture » (#963) and
 * « Compteur » (#965). Each saves itself, apart from « Enregistrer »;
 * nothing while « Essence » is off or the expense fills no pot.
 */
export function FillRows({ item }: { item: TransactionDto }) {
  const shares = useFuelShares().data?.shares ?? []
  const two = fillShare(shares, item, 2)
  const one = fillShare(shares, item, 1)
  return (
    <>
      {two && <CarRow item={item} share={two} />}
      {one && <OdometerRow item={item} />}
    </>
  )
}

/** The car Capi guessed; a tap on another one picks it, at once. */
function CarRow({
  item,
  share,
}: {
  item: TransactionDto
  share: FuelShareDto
}) {
  const theme = useTheme()
  const fill = useFuelMonths(share.id)
    .months.flatMap((month) => month.fills)
    .find((row) => row.transactionId === item.id)
  const [picked, setPicked] = useState<string | null>(null)
  if (!fill) return null
  return (
    <View style={{ gap: 8, paddingVertical: 10 }}>
      <View style={{ gap: 14, flexDirection: 'row', alignItems: 'center' }}>
        <Disc icon={CarFront} color={theme.warning} />
        <T size={18}>Voiture</T>
      </View>
      <ChoiceTiles
        options={share.cars.map((car) => ({ value: car.id, label: car.name }))}
        value={picked ?? fill.carId}
        onChange={(carId) => {
          setPicked(carId)
          void change(
            () => setFillCar(item.id, carId),
            () => setPicked(null),
          )
        }}
      />
    </View>
  )
}

/** The odometer, typed if the owner wants it, saved when the field is left. */
function OdometerRow({ item }: { item: TransactionDto }) {
  const reading = useQuery(odometerQuery(item.id))
  if (!reading.data) return null
  return (
    <OdometerField
      key={reading.data.km ?? 'none'}
      transactionId={item.id}
      km={reading.data.km}
      previousKm={reading.data.previousKm}
    />
  )
}

function OdometerField({
  transactionId,
  km,
  previousKm,
}: {
  transactionId: string
  km: number | null
  previousKm: number | null
}) {
  const was = km === null ? '' : String(km)
  const [text, setText] = useState(was)
  const [typing, setTyping] = useState(false)
  const save = () => {
    setTyping(false)
    const value = text === '' ? null : Number(text)
    if (value === km) return
    setOdometer(transactionId, value)
      .then(() => {
        haptic.done()
        return refreshAll()
      })
      .catch((failure: unknown) => {
        haptic.refused()
        setText(was)
        const low = failure instanceof ApiError && failure.status === 409
        toastFailed(low ? odometerTooLow(previousKm) : saveFailure(failure))
      })
  }
  const shown =
    !typing && text !== '' ? Number(text).toLocaleString('fr-FR') : text
  return (
    <View style={{ gap: 14, flexDirection: 'row', alignItems: 'center' }}>
      <DiscOf />
      <View style={{ flex: 1 }}>
        <UnitField
          label="Compteur"
          unit="km"
          whole
          maxLength={9}
          value={shown}
          onFocus={() => setTyping(true)}
          onBlur={save}
          onChange={(typed) => setText(odometerInput(typed))}
        />
      </View>
    </View>
  )
}

function DiscOf() {
  const theme = useTheme()
  return <Disc icon={Gauge} color={theme.warning} />
}
