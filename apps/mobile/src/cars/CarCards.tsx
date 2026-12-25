import { costPerKmText, kmText } from '@capi/shared/fuel'
import { Gauge, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import type { CarDto, FuelShareDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { openCar } from './open'
import { CarBadge } from './PotBar'
import { Who, whoName } from './Who'

/** What a card says of a car: the km read, what a km costs. */
function figures(car: CarDto) {
  return {
    km: car.odometer ? kmText(car.odometer.km) : '—',
    cost: costPerKmText(car.odometer?.costPerKm ?? car.costNow) ?? '—',
  }
}

/**
 * The cars as cards (the owner's « B · Cartes », #965): name and driver,
 * then the km between the last two odometer readings and the cost per km
 * (read there, else the one « Au km » uses; muted while not read). A tap
 * opens the car.
 */
export function CarCards({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const name = share.contactName
  return (
    <View style={{ gap: 12 }}>
      {share.cars.map((car) => {
        const { km, cost } = figures(car)
        return (
          <Press
            key={car.id}
            sink={0.98}
            accessibilityLabel={`${car.name}, ${whoName(car.driver, name)}, ${km}, ${cost}`}
            onPress={() => openCar(share.id, car.id)}
          >
            <Card style={{ padding: 14, gap: 12 }}>
              <View
                style={{ gap: 13, flexDirection: 'row', alignItems: 'center' }}
              >
                <CarBadge car={car} contactName={name} />
                <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
                  {car.name}
                </T>
                <Who driver={car.driver} name={name} />
              </View>
              <View
                style={{
                  gap: 12,
                  paddingHorizontal: 2,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View
                  style={{ gap: 7, flexDirection: 'row', alignItems: 'center' }}
                >
                  <Gauge size={17} color={theme.muted} />
                  <T size={17} tabular numberOfLines={1}>
                    {km}
                  </T>
                </View>
                <T
                  size={17}
                  tabular
                  numberOfLines={1}
                  color={car.costRead ? theme.foreground : theme.muted}
                >
                  {cost}
                </T>
              </View>
            </Card>
          </Press>
        )
      })}
      <Button
        kind="quiet"
        icon={Plus}
        label="Ajouter une voiture"
        onPress={() => openCar(share.id)}
      />
    </View>
  )
}
