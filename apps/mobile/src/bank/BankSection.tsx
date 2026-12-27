import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Landmark, Link, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { BankCard } from './BankCard'
import { bankConnectionsQuery } from './queries'

/** « Ma banque »: the banks to connect, in a half panel. */
function pickBank() {
  haptic.open()
  router.push('/banque')
}

/** The banks given a consent: one asked for and never given shows nothing. */
function useBanks() {
  const { data } = useQuery(bankConnectionsQuery)
  return {
    available: data?.available ?? false,
    given: (data?.connections ?? []).filter(({ state }) => state !== 'pending'),
  }
}

/**
 * The top of Relevés once a provider is set up (#1314, #1502): a card per
 * connected bank, or « Relier ma banque ». Nothing without a provider, nor
 * while the banks cannot be read: the page is then the file import alone.
 */
export function BankSection() {
  const theme = useTheme()
  const { available, given } = useBanks()
  const today = currentDay()
  if (given.length === 0)
    return available ? (
      <Card style={{ padding: 22, gap: 16, alignItems: 'center' }}>
        <Disc icon={Landmark} color={theme.primary} size={68} />
        <View style={{ alignSelf: 'stretch' }}>
          <Button icon={Link} label="Relier ma banque" onPress={pickBank} />
        </View>
      </Card>
    ) : null
  return given.map((connection) => (
    <BankCard key={connection.id} connection={connection} today={today} />
  ))
}

/** The web's « ⋮ » entry, as a quiet key under the page's last block. */
export function AnotherBank() {
  const { available, given } = useBanks()
  if (!available || given.length === 0) return null
  return (
    <Button
      kind="quiet"
      icon={Plus}
      label="Relier une autre banque"
      onPress={pickBank}
    />
  )
}
