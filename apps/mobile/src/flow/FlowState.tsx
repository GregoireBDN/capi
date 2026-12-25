import type { UseQueryResult } from '@tanstack/react-query'
import { Waypoints } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { MoneyFlowDto } from '#/api/types.gen'
import { Loading } from '#/home/Quiet'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'

/** Loading, failed and empty, the same on the month's page and a block's. */
export function FlowState({
  flow,
  children,
}: {
  flow: UseQueryResult<MoneyFlowDto>
  children: (data: MoneyFlowDto) => ReactNode
}) {
  if (!flow.data)
    return flow.isError ? (
      <LoadError
        error={flow.error}
        busy={flow.isFetching}
        onRetry={() => void flow.refetch()}
      />
    ) : (
      <View accessibilityLabel="Chargement" style={{ gap: 11 }}>
        <Loading />
        <Loading />
      </View>
    )
  if (flow.data.sources.length === 0)
    return <EmptyState icon={Waypoints} title="Rien ce mois-ci" />
  return children(flow.data)
}
