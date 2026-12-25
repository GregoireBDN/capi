import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { accountQuery } from '#/accounts/queries'
import { MovementsPanel } from '#/crypto/MovementsPanel'
import { movementsQuery } from '#/crypto/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A crypto account's movements (#296), a half panel: `?account=`. A
 * movement to link turns to the choice of its account, a page of the same
 * panel.
 */
export default function Movements() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const account = useQuery(accountQuery(accountId))
  const movements = useQuery(movementsQuery(accountId))
  return (
    <Sheet>
      {movements.data ? (
        <MovementsPanel
          accountId={accountId}
          movements={movements.data.items}
          writable={account.data?.archivedAt === null}
        />
      ) : (
        movements.isError && (
          <LoadError
            error={movements.error}
            busy={movements.isFetching}
            onRetry={() => void movements.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
