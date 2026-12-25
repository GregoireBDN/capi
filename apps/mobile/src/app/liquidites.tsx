import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { CashPanel } from '#/investments/CashPanel'
import { positionsQuery } from '#/investments/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * « Liquidités » of a PEA or a compte-titres as of today (#413), a half
 * panel on `?account=`.
 */
export default function Cash() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const positions = useQuery(positionsQuery(accountId))
  // As it opened: once saved, the lines read again under the panel.
  const [cash, setCash] = useState<number | null>(null)
  if (positions.data && cash === null) setCash(positions.data.cashCents)
  return (
    <Sheet>
      {cash !== null ? (
        <CashPanel accountId={accountId} cashCents={cash} />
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
