import { costPerKmText } from '@capi/shared/fuel'
import { Car, Check, ChevronLeft, ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { CarDto, FuelDriver, FuelShareDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { FirstPage, Hint } from '#/settle/Parts'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Who, whoName } from './Who'

const DRIVERS: readonly FuelDriver[] = ['me', 'contact']

/** What is known of a car in a few words: whose it is, what a km costs. */
function carFacts(share: FuelShareDto, car: CarDto, whose = true) {
  return [
    whose &&
      (car.driver === 'me' ? 'La mienne' : `Celle de ${share.contactName}`),
    costPerKmText(car.costNow ?? car.costPerKm),
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Who makes the trip and in which car, said in one card of the trip's
 * panel (#1269, his words of 2026-12-25: no choice on the first page); a
 * tap turns to `DriverPage`.
 */
export function DriverRow({
  share,
  driver,
  carId,
  onOpen,
}: {
  share: FuelShareDto
  driver: FuelDriver
  carId: string
  onOpen: () => void
}) {
  const theme = useTheme()
  const car = share.cars.find((one) => one.id === carId)
  const name = whoName(driver, share.contactName)
  const facts = car
    ? [car.name, carFacts(share, car, false)].filter(Boolean).join(' · ')
    : 'Sans voiture'
  return (
    <Press accessibilityLabel={`${name}, ${facts} : changer`} onPress={onOpen}>
      <Card
        style={{
          minHeight: 68,
          paddingVertical: 10,
          paddingHorizontal: 14,
          gap: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Who driver={driver} name={share.contactName} size={44} />
        <View style={{ flex: 1 }}>
          <T size={18} weight={600} numberOfLines={1}>
            {name}
          </T>
          <T size={16} color={theme.muted} numberOfLines={1}>
            {facts}
          </T>
        </View>
        <ChevronRight size={22} color={theme.muted} />
      </Card>
    </Press>
  )
}

function Choice({
  label,
  chosen,
  onPick,
  children,
}: {
  label: string
  chosen: boolean
  onPick: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <Press
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: chosen }}
      onPress={() => {
        haptic.key()
        onPick()
      }}
      style={{
        minHeight: 60,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {children}
      {chosen && <Check size={22} color={theme.primary} strokeWidth={3} />}
    </Press>
  )
}

/** The second page of the trip's panel: the two people, then the cars. */
export function DriverPage({
  share,
  driver,
  carId,
  onDriver,
  onCar,
  onBack,
}: {
  share: FuelShareDto
  driver: FuelDriver
  carId: string
  onDriver: (driver: FuelDriver) => void
  onCar: (carId: string) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const card = { paddingVertical: 4, paddingHorizontal: 14 }
  return (
    <FirstPage title="Qui conduit">
      <Card accessibilityRole="radiogroup" style={card}>
        {DRIVERS.map((one) => (
          <Choice
            key={one}
            label={whoName(one, share.contactName)}
            chosen={driver === one}
            onPick={() => onDriver(one)}
          >
            <Who driver={one} name={share.contactName} />
            <T size={18} numberOfLines={1} style={{ flex: 1 }}>
              {whoName(one, share.contactName)}
            </T>
          </Choice>
        ))}
      </Card>
      <Hint>Voiture</Hint>
      <Card accessibilityRole="radiogroup" style={card}>
        {share.cars.map((car) => (
          <Choice
            key={car.id}
            label={`${car.name}, ${carFacts(share, car)}`}
            chosen={carId === car.id}
            onPick={() => onCar(car.id)}
          >
            <Disc icon={Car} color={theme.muted} />
            <View style={{ flex: 1 }}>
              <T size={18} numberOfLines={1}>
                {car.name}
              </T>
              <T size={16} color={theme.muted} numberOfLines={1}>
                {carFacts(share, car)}
              </T>
            </View>
          </Choice>
        ))}
      </Card>
      <Button kind="quiet" icon={ChevronLeft} label="Retour" onPress={onBack} />
    </FirstPage>
  )
}
