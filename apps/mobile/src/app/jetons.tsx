import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { accountQuery } from '#/accounts/queries'
import { evmChainsOf } from '#/crypto/AccountMore'
import { walletKeysQuery, walletTokensQuery } from '#/crypto/queries'
import { TokensPanel } from '#/crypto/TokensPanel'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * The tokens a wallet reads (#269), a half panel: `?account=`. « Ajouter
 * un jeton » is a page of the same panel.
 */
export default function Tokens() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const account = useQuery(accountQuery(accountId))
  const keys = useQuery(walletKeysQuery(accountId))
  const tokens = useQuery(walletTokensQuery(accountId))
  return (
    <Sheet>
      {tokens.data ? (
        <TokensPanel
          accountId={accountId}
          tokens={tokens.data}
          chains={evmChainsOf(keys.data ?? [])}
          writable={account.data?.archivedAt === null}
        />
      ) : (
        tokens.isError && (
          <LoadError
            error={tokens.error}
            busy={tokens.isFetching}
            onRetry={() => void tokens.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
