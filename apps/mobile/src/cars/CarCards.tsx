import { Car, ChevronRight, Plus } from 'lucide-react-native'
import type { FuelShareDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { usePersonColor } from '#/owed/PersonDisc'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { openCar } from './open'
import { LINE, Tile } from './Tile'
import { Who, whoName } from './Who'

/**
 * The cars as the lines of one card (the owner's « Une question, puis les
 * voitures », 2026-12-30, #1818, the web's card): its square, its name, who
 * drives it; a tap opens it, where its cost per km is. The last line adds
 * one. A page of settings: no km read, no cost here.
 */
export function CarCards({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const name = share.contactName
  const theirs = usePersonColor(name)
  return (
    <Card style={{ padding: 4, gap: 2 }}>
      {share.cars.map((car) => (
        <Press
          key={car.id}
          sink={0.98}
          accessibilityLabel={`${car.name}, ${whoName(car.driver, name)}`}
          onPress={() => openCar(share.id, car.id)}
          style={LINE}
        >
          <Tile
            icon={Car}
            color={car.driver === 'me' ? theme.primary : theirs}
          />
          <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
            {car.name}
          </T>
          <Who driver={car.driver} name={name} size={30} />
          <ChevronRight size={20} color={theme.muted} />
        </Press>
      ))}
      <Press
        sink={0.98}
        accessibilityLabel="Ajouter une voiture"
        onPress={() => openCar(share.id)}
        style={LINE}
      >
        <Tile icon={Plus} color={theme.band} ink={theme.primary} />
        <T weight={500} color={theme.primary} style={{ flex: 1 }}>
          Ajouter une voiture
        </T>
      </Press>
    </Card>
  )
}
