import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { accountQuery } from '#/accounts/queries'
import type { CryptoPendingItemDto } from '#/api/types.gen'
import { PendingAnswer, PendingAnswered } from '#/crypto/PendingPanel'
import { pendingQuery } from '#/crypto/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * « À préciser » of a crypto account (#373), a half panel: `?account=&id=`
 * opens the answers to one movement, `?account=` alone the answers already
 * given, each with « Annuler ».
 */
export default function PendingPanel() {
  const { account: accountId, id } = useLocalSearchParams<{
    account: string
    id?: string
  }>()
  const account = useQuery(accountQuery(accountId))
  const pending = useQuery(pendingQuery(accountId))
  // As it opened: once answered, the list reads again under the panel.
  const [kept, setKept] = useState<CryptoPendingItemDto | null>(null)
  const found =
    kept ?? pending.data?.items.find((item) => item.movementId === id) ?? null
  if (found && !kept) setKept(found)
  if (pending.isError && !pending.data)
    return (
      <Sheet>
        <LoadError
          error={pending.error}
          busy={pending.isFetching}
          onRetry={() => void pending.refetch()}
        />
      </Sheet>
    )
  if (!pending.data) return <Sheet>{null}</Sheet>
  if (!id)
    return (
      <Sheet>
        <PendingAnswered
          answered={pending.data.answered}
          writable={account.data?.archivedAt === null}
        />
      </Sheet>
    )
  return (
    <Sheet>
      {found ? (
        <PendingAnswer item={found} />
      ) : (
        <View style={{ padding: 18, paddingTop: 40 }}>
          <EmptyState icon={SearchX} title="Ce mouvement est déjà précisé" />
        </View>
      )}
    </Sheet>
  )
}
