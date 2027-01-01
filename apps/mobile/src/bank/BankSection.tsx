import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Landmark, Link, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { PageEnd } from '#/nav/PageEnd'
import { Button } from '#/ui/Button'
import { BankDisc } from '#/ui/BankDisc'
import { T } from '#/ui/T'
import { BankRow, WhiteKey } from './BankRow'
import { bankConnectionsQuery } from './queries'

/** « Ma banque »: the banks to connect, in a half panel. */
function pickBank() {
  haptic.open()
  router.push('/banque')
}

/** The banks given a consent: one asked for and never given shows nothing. */
export function useBanks() {
  const { data, isPending } = useQuery(bankConnectionsQuery)
  return {
    isPending,
    available: data?.available ?? false,
    given: (data?.connections ?? []).filter(({ state }) => state !== 'pending'),
  }
}

/**
 * The banks on the pale blue card of Relevés once a provider is set up
 * (#1314, #1502, #1650): a line per connected bank, or « Relier ». Nothing
 * without a provider, nor while the banks cannot be read.
 */
export function BankSection({
  ownBank,
}: {
  /** The bank the accounts are all at, named before it is connected. */
  ownBank: string | null
}) {
  const { available, given } = useBanks()
  const today = currentDay()
  if (given.length === 0)
    return available ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <BankDisc name={ownBank ?? ''} icon={Landmark} />
        <T weight={600} numberOfLines={1} style={{ flex: 1 }}>
          {ownBank ?? 'Ma banque'}
        </T>
        <WhiteKey
          icon={Link}
          label="Relier"
          said="Relier ma banque"
          onPress={pickBank}
        />
      </View>
    ) : null
  return given.map((connection) => (
    <BankRow key={connection.id} connection={connection} today={today} />
  ))
}

/** Rare once a bank is there: at the page's end, as on the web. */
export function AnotherBank() {
  const { available, given } = useBanks()
  if (!available || given.length === 0) return null
  return (
    <PageEnd>
      <Button
        kind="card"
        icon={Plus}
        label="Relier une autre banque"
        onPress={pickBank}
      />
    </PageEnd>
  )
}
