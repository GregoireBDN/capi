import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { accountQuery } from '#/accounts/queries'
import { KeysPanel } from '#/crypto/KeysPanel'
import { walletKeysQuery } from '#/crypto/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A wallet's public keys (#294), a half panel: `?account=`. A key, its
 * address type and « Ajouter une clé » are pages of the same panel.
 */
export default function Keys() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const account = useQuery(accountQuery(accountId))
  const keys = useQuery(walletKeysQuery(accountId))
  return (
    <Sheet>
      {keys.data ? (
        <KeysPanel
          accountId={accountId}
          keys={keys.data}
          provider={account.data?.institution ?? undefined}
          writable={account.data?.archivedAt === null}
        />
      ) : (
        keys.isError && (
          <LoadError
            error={keys.error}
            busy={keys.isFetching}
            onRetry={() => void keys.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
