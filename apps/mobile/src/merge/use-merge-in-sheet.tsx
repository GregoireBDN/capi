import { useQuery } from '@tanstack/react-query'
import { Merge } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard } from 'react-native'
import { MERGE_WORDS } from '@capi/shared/transaction-merge'
import type { TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { toastFailed } from '#/ui/Toast'
import { MergePages } from './MergePages'
import { mergeCandidatesQuery } from './queries'

/**
 * « Fusionner avec la banque » on a planned operation's own panel (#1904):
 * the key, only when a bank row may be it, and the merge's pages, which
 * take the panel's place while open. Not over changes still to save: the
 * merge would drop them.
 */
export function useMergeInSheet({
  item,
  onDone,
}: {
  item: TransactionDto
  onDone: () => void
}): {
  /** `changed`: something on the panel is not saved yet. */
  mergeKey: (changed: boolean) => ReactNode
  mergePages: ReactNode
} {
  const [merging, setMerging] = useState(false)
  const { data } = useQuery({
    ...mergeCandidatesQuery(item.id),
    enabled: item.expectedRecurringItemId !== null,
  })
  if (!data || data.candidates.length === 0)
    return { mergeKey: () => null, mergePages: null }
  const start = (changed: boolean) => {
    Keyboard.dismiss()
    if (changed) {
      haptic.refused()
      return toastFailed(MERGE_WORDS.saveFirst)
    }
    haptic.open()
    setMerging(true)
  }
  return {
    mergeKey: (changed) => (
      <Button
        kind="card"
        icon={Merge}
        label={MERGE_WORDS.withBank}
        onPress={() => start(changed)}
      />
    ),
    mergePages: merging && (
      <MergePages
        expected={data.expected}
        candidates={data.candidates}
        onBack={() => setMerging(false)}
        onDone={onDone}
      />
    ),
  }
}
