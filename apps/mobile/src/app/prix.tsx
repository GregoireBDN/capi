import { currentDay } from '@capi/shared/calendar'
import { pricedByHand } from '@capi/shared/title-prices'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ChartLine } from 'lucide-react-native'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { PricesPanel } from '#/investments/PricesPanel'
import { positionsQuery } from '#/investments/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * Today's prices of a PEA's or a compte-titres' titles typed by hand, all in
 * one half panel (#1990) on `?account=`: opened from the account's page or
 * from « À faire ».
 */
export default function Prices() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const positions = useQuery(positionsQuery(accountId))
  // As it opened: once saved, the lines read again under the panel.
  const [kept, setKept] = useState<PositionLineDto[] | null>(null)
  if (positions.data && !kept) setKept(pricedByHand(positions.data.lines))
  return (
    <Sheet>
      {kept?.length === 0 && (
        <EmptyState icon={ChartLine} title="Les prix arrivent tout seuls" />
      )}
      {kept && kept.length > 0 && (
        <PricesPanel accountId={accountId} lines={kept} today={currentDay()} />
      )}
      {!kept && positions.isError && (
        <LoadError
          error={positions.error}
          busy={positions.isFetching}
          onRetry={() => void positions.refetch()}
        />
      )}
    </Sheet>
  )
}
