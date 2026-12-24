import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { accountQuery } from '#/accounts/queries'
import { AddPanel } from '#/crypto/AddPanel'
import { holdingsQuery } from '#/crypto/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/** A manual account turned into a wallet or a platform, once it is read. */
function Link({ accountId }: { accountId: string }) {
  const account = useQuery(accountQuery(accountId))
  const holdings = useQuery(holdingsQuery(accountId))
  const failed = account.isError ? account : holdings.isError ? holdings : null
  if (account.data && holdings.data)
    return (
      <AddPanel account={account.data} held={holdings.data.holdings.length} />
    )
  return (
    failed && (
      <LoadError
        error={failed.error}
        busy={failed.isFetching}
        onRetry={() => void failed.refetch()}
      />
    )
  )
}

/**
 * « Ajouter des cryptos » (#295), a half panel: a platform, a wallet and
 * its public keys, or a manual account. `?account=` links that manual
 * account to a wallet or a platform instead (#207).
 */
export default function AddCrypto() {
  const { account } = useLocalSearchParams<{ account?: string }>()
  return <Sheet>{account ? <Link accountId={account} /> : <AddPanel />}</Sheet>
}
