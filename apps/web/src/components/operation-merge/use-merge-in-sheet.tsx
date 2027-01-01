import { Button, cn } from '@capi/ui'
import { MERGE_WORDS } from '@capi/shared/transaction-merge'
import { useQuery } from '@tanstack/react-query'
import { MergeIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { FORM_SHEET_KEY } from '#/components/sheets'
import { toast } from '#/lib/toast'
import { MergePanel } from './MergePanel'
import { mergeCandidatesQuery } from './queries'

/**
 * « Fusionner avec la banque » on a planned operation's own sheet (#1904):
 * the key, only when a bank row may be it, and the merge's pages, which
 * take the sheet's place while open. Not over changes still to save: the
 * merge would drop them.
 */
export function useMergeInSheet({
  open,
  item,
  dirty,
  onDone,
}: {
  open: boolean
  item: TransactionDto | undefined
  dirty: boolean
  onDone: () => void
}): { mergeKey: ReactNode; mergePages: ReactNode } {
  const [merging, setMerging] = useState(false)
  useEffect(() => {
    if (open) setMerging(false)
  }, [open])
  const planned = open && item?.expectedRecurringItemId != null
  const { data } = useQuery({
    ...mergeCandidatesQuery(item?.id ?? ''),
    enabled: planned,
  })
  if (!planned || !data || data.candidates.length === 0)
    return { mergeKey: null, mergePages: null }
  return {
    mergeKey: (
      <Button
        type="button"
        variant="secondary"
        iconStart={<MergeIcon />}
        className={cn(FORM_SHEET_KEY, 'text-primary px-3')}
        onClick={() =>
          dirty ? toast.error(MERGE_WORDS.saveFirst) : setMerging(true)
        }
      >
        {MERGE_WORDS.withBank}
      </Button>
    ),
    mergePages: merging && (
      <MergePanel
        expected={data.expected}
        candidates={data.candidates}
        onBack={() => setMerging(false)}
        onDone={onDone}
      />
    ),
  }
}
