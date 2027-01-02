import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PositionLineDto } from '#/api/types.gen'
import { LineForm } from '#/investments/LinePanel'
import { PriceForm } from '#/investments/PricePanel'
import { TradeForm } from '#/investments/TradePanel'
import { positionsQuery } from '#/investments/queries'
import { accountsQuery } from '#/lib/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A title of a PEA or a compte-titres (#413), a half panel: `?account=`
 * adds one (#1955), `&isin=` changes that one or takes it off, `&on=price`
 * types its price of a day, `&on=buy` or `&on=sell` says how many of it were
 * bought or sold (#1956).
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
      <Asked
        {...kept}
        accountId={params.account}
        kind={type === 'securities' ? type : 'brokerage'}
        on={params.on}
      />
    </Sheet>
  )
}

/** What was asked of the title, on its figures unless told otherwise. */
function Asked({
  accountId,
  kind,
  line,
  lines,
  on,
}: {
  accountId: string
  kind: 'brokerage' | 'securities'
  line: PositionLineDto | null
  lines: PositionLineDto[]
  on?: string
}) {
  if (line && on === 'price')
    return <PriceForm line={line} today={currentDay()} />
  if (line && (on === 'buy' || on === 'sell'))
    return <TradeForm accountId={accountId} line={line} side={on} />
  return (
    <LineForm
      accountId={accountId}
      kind={kind}
      line={line ?? undefined}
      lines={lines}
    />
  )
}
