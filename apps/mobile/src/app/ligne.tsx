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
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A line of a PEA or a compte-titres (#413), a half panel: `?account=`
 * adds one, `&isin=` changes that one or takes it off, `&on=price` types
 * its price of a day.
 */
export default function Line() {
  const params = useLocalSearchParams<{
    account: string
    isin?: string
    on?: string
  }>()
  const positions = useQuery(positionsQuery(params.account))
  // As it opened: once saved, the lines read again under the panel.
  const [kept, setKept] = useState<{
    line: PositionLineDto | null
    index: number
    held: string[]
  } | null>(null)
  if (positions.data && !kept) {
    const index = positions.data.lines.findIndex(
      (line) => line.isin === params.isin,
    )
    const held = positions.data.lines.map((line) => line.isin)
    setKept(
      index === -1
        ? { line: null, index: held.length, held }
        : { line: positions.data.lines[index], index, held },
    )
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
          <EmptyState icon={SearchX} title="Cette ligne n’est plus là" />
        </View>
      </Sheet>
    )
  return (
    <Sheet>
      {kept.line && params.on === 'price' ? (
        <PriceForm line={kept.line} index={kept.index} today={currentDay()} />
      ) : (
        <LineForm
          accountId={params.account}
          line={kept.line ?? undefined}
          index={kept.index}
          held={kept.held}
        />
      )}
    </Sheet>
  )
}
