import { holdsTitles } from '@capi/shared/accounts'
import { currentDay } from '@capi/shared/calendar'
import { formatShortDay } from '@capi/shared/period'
import { dividendsSummary } from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Coins } from 'lucide-react-native'
import { MoreSection } from '#/accounts/MoreSection'
import { ValuesRow } from '#/accounts/ValuesRow'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { openDividends, openLinkedTransfers } from './open'
import { dividendsQuery, linkedTransfersQuery } from './queries'

/**
 * « Plus d’informations » of a PEA, a compte-titres, a life insurance or
 * employee savings (#447): the linked transfers once there are some,
 * the dividends (#414; a PEA's once it has some, #1658), then the values, where the statements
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
    enabled: holdsTitles(account.type),
  })
  const linked = transfers.data?.items ?? []
  const paid = dividends.data?.dividends
  const withDividends =
    paid !== undefined && (paid.length > 0 || (writable && securities))
  const withValues = writable || (valueCount ?? 0) > 0
  if (linked.length === 0 && !withDividends && !withValues) return null
  return (
    <MoreSection>
      {linked.length > 0 && (
        <Row
          card
          leading={<Disc icon={ArrowLeftRight} color={theme.primary} />}
          title="Virements"
          subtitle={`${transfers.data?.total ?? linked.length} · le dernier le ${formatShortDay(linked[0].bookingDate, year)}`}
          onPress={() => openLinkedTransfers(account.id)}
        />
      )}
      {withDividends && (
        <Row
          card
          leading={<Disc icon={Coins} color={theme.primary} />}
          title="Dividendes"
          subtitle={dividendsSummary(paid, year)}
          onPress={() => openDividends(account.id)}
        />
      )}
      <ValuesRow account={account} count={valueCount} />
    </MoreSection>
  )
}
