import type { CryptoAddAccount } from '@capi/shared/crypto-add'
import { cryptoAddAccounts } from '@capi/shared/crypto-add-account'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { accountQuery } from '#/accounts/queries'
import { AddCrypto } from '#/crypto/add/AddCrypto'
import { InPanel } from '#/crypto/add/frame'
import { LinkPanel } from '#/crypto/LinkPanel'
import { holdingsQuery } from '#/crypto/queries'
import { Gated } from '#/nav/Gated'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * From an account's page: a platform's takes one more statement, a manual one
 * is turned into a wallet or a platform, once it is read.
 */
function From({ accountId }: { accountId: string }) {
  const account = useQuery(accountQuery(accountId))
  const holdings = useQuery(holdingsQuery(accountId))
  const failed = account.isError ? account : holdings.isError ? holdings : null
  if (account.data?.cryptoSource === 'exchange')
    return <Journey into={cryptoAddAccounts([account.data]).at(0)} />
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

const Journey = ({ into }: { into?: CryptoAddAccount }) => (
  <InPanel>
    <AddCrypto into={into} onDone={() => router.back()} />
  </InPanel>
)

/**
 * « Ajouter des cryptos » (#295, #1954), a half panel: where they are, by
 * logo, then a statement, an address or their quantities. `?account=` opens
 * it at that platform's account, or links that manual one to a wallet or a
 * platform (#207). Nothing of it where the module is off or closed (#1964).
 */
export default function AddCryptoPanel() {
  const { account } = useLocalSearchParams<{ account?: string }>()
  return (
    <Gated path="/crypto">
      <Sheet>{account ? <From accountId={account} /> : <Journey />}</Sheet>
    </Gated>
  )
}
