import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { accountQuery } from '#/accounts/queries'
import type { AccountDto, PositionsDto } from '#/api/types.gen'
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
  const account = useQuery(accountQuery(accountId))
  const positions = useQuery(positionsQuery(accountId))
  // As it opened: once saved, the lines read again under the panel.
  const [kept, setKept] = useState<{
    account: AccountDto
    positions: PositionsDto
  } | null>(null)
  if (account.data && positions.data && !kept)
    setKept({ account: account.data, positions: positions.data })
  const failed = [account, positions].find((query) => query.isError)
  return (
    <Sheet>
      {kept ? (
        <CashPanel {...kept} />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
