import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { HoldingForm } from '#/crypto/HoldingForm'
import { holdingsQuery } from '#/crypto/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * A line typed by hand on a crypto account (#323), a half panel:
 * `?account=` adds one, `&id=` corrects or deletes that one.
 */
export default function Holding() {
  const { account: accountId, id } = useLocalSearchParams<{
    account: string
    id?: string
  }>()
  const holdings = useQuery(holdingsQuery(accountId))
  // As it opened: once saved, the list reads again under the panel.
  const [kept, setKept] = useState<ValuedHoldingDto | null>(null)
  const found =
    kept ?? holdings.data?.holdings.find((line) => line.id === id) ?? null
  if (found && !kept) setKept(found)
  if (holdings.isError && !holdings.data)
    return (
      <Sheet>
        <LoadError
          error={holdings.error}
          busy={holdings.isFetching}
          onRetry={() => void holdings.refetch()}
        />
      </Sheet>
    )
  if (!holdings.data) return <Sheet>{null}</Sheet>
  return (
    <Sheet>
      {id && (!found || found.origin !== 'manual') ? (
        <View style={{ padding: 18, paddingTop: 40 }}>
          <EmptyState icon={SearchX} title="Cette ligne ne se modifie pas" />
        </View>
      ) : (
        <HoldingForm
          accountId={accountId}
          holding={found ?? undefined}
          priceApiEnabled={holdings.data.priceApiEnabled}
        />
      )}
    </Sheet>
  )
}
