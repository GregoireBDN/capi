import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Keyboard } from 'react-native'
import { accountQuery, interestQuery } from '#/accounts/queries'
import { RateForm } from '#/accounts/RateForm'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/** A savings account's rate (#2001), a half panel on `?account=`. */
export default function RatePanel() {
  const { account: accountId } = useLocalSearchParams<{ account: string }>()
  const account = useQuery(accountQuery(accountId))
  const interest = useQuery(interestQuery(accountId))
  const failed = [account, interest].find((query) => query.isError)
  return (
    <Sheet>
      {account.data && interest.data ? (
        <RateForm
          account={account.data}
          interest={interest.data}
          today={currentDay()}
          onDone={() => {
            Keyboard.dismiss()
            router.back()
          }}
        />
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
