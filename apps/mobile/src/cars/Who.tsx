import { User } from 'lucide-react-native'
import type { FuelDriver } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { PersonDisc } from '#/owed/PersonDisc'
import { Disc } from '#/ui/Disc'

/** The owner's blue disc, or the contact's own. */
export function Who({
  driver,
  name,
  size = 36,
}: {
  driver: FuelDriver
  /** The contact's name. */
  name: string
  size?: number
}) {
  const theme = useTheme()
  return driver === 'me' ? (
    <Disc icon={User} color={theme.primary} solid size={size} />
  ) : (
    <PersonDisc name={name} size={size} />
  )
}

/** « Moi », or the contact's name. */
export const whoName = (driver: FuelDriver, name: string) =>
  driver === 'me' ? 'Moi' : name
