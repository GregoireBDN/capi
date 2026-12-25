import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { LinkedTransfersPanel } from '#/investments/LinkedTransfersPanel'
import { linkedTransfersQuery } from '#/investments/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * The bank transfers linked to an investment account (#296), a half panel
 * on `?account=`.
 */
export default function LinkedTransfers() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const transfers = useQuery(linkedTransfersQuery(accountId))
  return (
    <Sheet>
      {transfers.data ? (
        <LinkedTransfersPanel data={transfers.data} />
      ) : (
        transfers.isError && (
          <LoadError
            error={transfers.error}
            busy={transfers.isFetching}
            onRetry={() => void transfers.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
