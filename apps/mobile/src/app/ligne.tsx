import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PositionsDto } from '#/api/types.gen'
import { LineForm } from '#/investments/LinePanel'
import { TitlePanel } from '#/investments/TitlePanel'
import { positionsQuery } from '#/investments/queries'
import { accountsQuery } from '#/lib/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A title of a PEA or a compte-titres (#413), a half panel: `?account=`
 * adds one (#1955), `&isin=` opens that one, with what can be done with it
 * (#1956).
 */
export default function Line() {
  const params = useLocalSearchParams<{ account: string; isin?: string }>()
  const positions = useQuery(positionsQuery(params.account))
  const account = useQuery(accountsQuery).data?.find(
    ({ id }) => id === params.account,
  )
  return (
    <Sheet>
      {positions.data ? (
        <Asked
          accountId={params.account}
          where={account?.type === 'securities' ? account.type : 'brokerage'}
          writable={account?.archivedAt === null}
          isin={params.isin}
          data={positions.data}
        />
      ) : (
        positions.isError && (
          <LoadError
            error={positions.error}
            busy={positions.isFetching}
            onRetry={() => void positions.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Asked({
  accountId,
  where,
  writable,
  isin,
  data,
}: {
  accountId: string
  where: 'brokerage' | 'securities'
  writable: boolean
  isin?: string
  data: PositionsDto
}) {
  // As it opened: once saved, the titles read again under the panel.
  const [first] = useState(data)
  if (!isin)
    return <LineForm accountId={accountId} kind={where} lines={first.lines} />
  if (!first.lines.some((line) => line.isin === isin))
    return (
      <View style={{ padding: 18, paddingTop: 40 }}>
        <EmptyState icon={SearchX} title="Ce titre n’est plus là" />
      </View>
    )
  return (
    <TitlePanel
      accountId={accountId}
      where={where}
      writable={writable}
      isin={isin}
      data={data}
    />
  )
}
