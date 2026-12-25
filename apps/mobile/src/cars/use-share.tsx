import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { FuelShareDto } from '#/api/types.gen'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { useFuelShares } from './queries'

/**
 * The share a panel was opened on, as it opened: once saved the page reads
 * again under the panel, and a car just deleted stays shown on the way down.
 * `missing` is what the panel shows instead while there is none.
 */
export function usePanelShare(id: string): {
  share: FuelShareDto | null
  missing: ReactNode
} {
  const read = useFuelShares()
  const found = read.data?.shares.find((row) => row.id === id) ?? null
  const [kept, setKept] = useState<FuelShareDto | null>(null)
  if (found && !kept) setKept(found)
  const missing = read.isError ? (
    <LoadError
      error={read.error}
      busy={read.isFetching}
      onRetry={() => void read.refetch()}
    />
  ) : (
    read.data && (
      <View style={{ padding: 18, paddingTop: 40 }}>
        <EmptyState icon={SearchX} title="Partage introuvable" />
      </View>
    )
  )
  return { share: kept ?? found, missing }
}
