import { currentDay } from '@capi/shared/calendar'
import { takesInvestedBase } from '@capi/shared/invested'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { accountQuery, performanceQuery } from '#/accounts/queries'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { InvestedPanel } from '#/investments/InvestedPanel'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * What was invested in a PEA, a compte-titres, a life insurance or
 * employee savings up to a day (#360), a half panel on `?account=`.
 */
export default function Invested() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const account = useQuery(accountQuery(accountId))
  const performance = useQuery(performanceQuery(accountId))
  // As it opened: once saved, the figures read again under the panel.
  const [kept, setKept] = useState<{
    account: AccountDto
    performance: AccountPerformanceDto
  } | null>(null)
  if (account.data && performance.data && !kept)
    setKept({ account: account.data, performance: performance.data })
  const failed = account.isError
    ? account
    : performance.isError
      ? performance
      : null
  if (!kept)
    return (
      <Sheet>
        {failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )}
      </Sheet>
    )
  return (
    <Sheet>
      {takesInvestedBase(kept.account) ? (
        <InvestedPanel {...kept} today={currentDay()} />
      ) : (
        <View style={{ padding: 18, paddingTop: 40 }}>
          <EmptyState icon={SearchX} title="Rien à saisir sur ce compte" />
        </View>
      )}
    </Sheet>
  )
}
