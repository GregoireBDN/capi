import { splitKeySummary } from '@capi/shared/account-envelopes'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ChartPie } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { envelopesQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { accountEnvelopesQuery } from './queries'

/**
 * « Clé de répartition », a card of an account's « Plus d’informations »
 * (#1547, the owner's « Enveloppes, opérations, clé en bas », 2027-01-01:
 * it is set once): a tap opens the panel that changes it. None without an
 * envelope, with the module off, nor on an archived account: nothing is
 * saved on it any more.
 */
export function SplitKeyRow({
  accountId,
  writable,
}: {
  accountId: string
  writable: boolean
}) {
  const theme = useTheme()
  const enabled = useModules()('envelopes') && writable
  const split = useQuery({ ...accountEnvelopesQuery(accountId), enabled })
  const all = useQuery({ ...envelopesQuery, enabled })
  if (!enabled || !split.data || !all.data?.length) return null
  return (
    <Row
      card
      leading={<Disc icon={ChartPie} color={theme.primary} />}
      title="Clé de répartition"
      subtitle={splitKeySummary(split.data)}
      onPress={() => {
        haptic.open()
        router.push({ pathname: '/cle', params: { account: accountId } })
      }}
    />
  )
}
