import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { accountQuery } from '#/accounts/queries'
import { AddCrypto } from '#/crypto/add/AddCrypto'
import { InPanel } from '#/crypto/add/frame'
import { LinkPanel } from '#/crypto/LinkPanel'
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
      <LinkPanel account={account.data} held={holdings.data.holdings.length} />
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
 * « Ajouter des cryptos » (#295, #1954), a half panel: where they are, by
 * logo, then a statement, an address or their quantities. `?account=` links
 * that manual account to a wallet or a platform instead (#207).
 */
export default function AddCryptoPanel() {
  const { account } = useLocalSearchParams<{ account?: string }>()
  return (
    <Sheet>
      {account ? (
        <Link accountId={account} />
      ) : (
        <InPanel>
          <AddCrypto onDone={() => router.back()} />
        </InPanel>
      )}
    </Sheet>
  )
}
