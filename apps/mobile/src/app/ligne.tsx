import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PositionLineDto } from '#/api/types.gen'
import { LineForm } from '#/investments/LinePanel'
import { PriceForm } from '#/investments/PricePanel'
import { positionsQuery } from '#/investments/queries'
import { accountsQuery } from '#/lib/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A title of a PEA or a compte-titres (#413), a half panel: `?account=`
 * adds one (#1955), `&isin=` changes that one or takes it off, `&on=price`
 * types its price of a day.
 */
export default function Line() {
  const params = useLocalSearchParams<{
    account: string
    isin?: string
    on?: string
  }>()
  const positions = useQuery(positionsQuery(params.account))
  const type = useQuery(accountsQuery).data?.find(
    (account) => account.id === params.account,
  )?.type
  // As it opened: once saved, the lines read again under the panel.
  const [kept, setKept] = useState<{
    line: PositionLineDto | null
    lines: PositionLineDto[]
  } | null>(null)
  if (positions.data && !kept) {
    const { lines } = positions.data
    setKept({
      line: lines.find((line) => line.isin === params.isin) ?? null,
      lines,
    })
  }
  if (positions.isError && !positions.data)
    return (
      <Sheet>
        <LoadError
          error={positions.error}
          busy={positions.isFetching}
          onRetry={() => void positions.refetch()}
        />
      </Sheet>
    )
  if (!kept) return <Sheet>{null}</Sheet>
  if (params.isin && !kept.line)
    return (
      <Sheet>
        <View style={{ padding: 18, paddingTop: 40 }}>
          <EmptyState icon={SearchX} title="Ce titre n’est plus là" />
        </View>
      </Sheet>
    )
  return (
    <Sheet>
      {kept.line && params.on === 'price' ? (
        <PriceForm line={kept.line} today={currentDay()} />
      ) : (
        <LineForm
          accountId={params.account}
          kind={type === 'securities' ? type : 'brokerage'}
          line={kept.line ?? undefined}
          lines={kept.lines}
        />
      )}
    </Sheet>
  )
}
