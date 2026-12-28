import {
  accountSource,
  sourceSummary,
  takesSource,
} from '@capi/shared/account-source'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FileUp, Landmark, PencilLine } from 'lucide-react-native'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { bankConnectionsQuery } from './queries'

export const SOURCE_ICONS = {
  bank: Landmark,
  file: FileUp,
  balance: PencilLine,
}

/**
 * Where a checking or savings account's operations come from (#1524): its
 * bank, « Fichier » or « Solde seul », amber once the bank's consent is
 * over. A tap opens the panel that changes it. An archived account has
 * none: nothing feeds it any more.
 */
export function SourceRow({
  account,
  today,
  bare = false,
}: {
  account: AccountDto
  today: string
  /** A line of a card that is already there, not a card of its own. */
  bare?: boolean
}) {
  const theme = useTheme()
  const banks = useQuery(bankConnectionsQuery)
  if (account.archivedAt !== null) return null
  if (!takesSource(account) || !banks.data) return null
  const source = accountSource(account, banks.data.connections, today)
  const row = (
    <Row
      leading={
        <Disc
          icon={SOURCE_ICONS[source.kind]}
          color={source.renew ? theme.amber : theme.primary}
        />
      }
      title="Source"
      subtitle={sourceSummary(source)}
      onPress={() => {
        haptic.open()
        router.push({ pathname: '/source', params: { id: account.id } })
      }}
    />
  )
  return bare ? row : <Card style={{ paddingVertical: 4 }}>{row}</Card>
}
