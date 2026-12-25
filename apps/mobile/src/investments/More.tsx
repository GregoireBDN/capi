import { currentDay } from '@capi/shared/calendar'
import { formatShortDay } from '@capi/shared/period'
import { dividendsSummary } from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Coins } from 'lucide-react-native'
import { View } from 'react-native'
import { ValuesRow } from '#/accounts/ValuesRow'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { openDividends, openLinkedTransfers } from './open'
import { dividendsQuery, linkedTransfersQuery } from './queries'

/**
 * « Plus d’informations » of a PEA, a compte-titres, a life insurance or
 * employee savings (#447): the linked transfers once there are some, a
 * compte-titres' dividends (#414), then the values, where the statements
 * of the lines are too (#1281).
 */
export function MoreInformation({
  account,
  valueCount,
}: {
  account: AccountDto
  /** How many values it has; unknown while they are read. */
  valueCount: number | undefined
}) {
  const theme = useTheme()
  const year = currentDay().slice(0, 4)
  const writable = account.archivedAt === null
  const securities = account.type === 'securities'
  const transfers = useQuery(linkedTransfersQuery(account.id))
  const dividends = useQuery({
    ...dividendsQuery(account.id),
    enabled: securities,
  })
  const linked = transfers.data?.items ?? []
  const paid = dividends.data?.dividends
  const withDividends = paid !== undefined && (paid.length > 0 || writable)
  const withValues = writable || (valueCount ?? 0) > 0
  if (linked.length === 0 && !withDividends && !withValues) return null
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>Plus d’informations</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {linked.length > 0 && (
          <Row
            leading={<Disc icon={ArrowLeftRight} color={theme.primary} />}
            title="Virements liés"
            subtitle={`${transfers.data?.total ?? linked.length} · le dernier le ${formatShortDay(linked[0].bookingDate, year)}`}
            onPress={() => openLinkedTransfers(account.id)}
          />
        )}
        {withDividends && (
          <Row
            leading={<Disc icon={Coins} color={theme.primary} />}
            title="Dividendes"
            subtitle={dividendsSummary(paid, year)}
            onPress={() => openDividends(account.id)}
          />
        )}
        <ValuesRow account={account} count={valueCount} bare />
      </Card>
    </View>
  )
}
