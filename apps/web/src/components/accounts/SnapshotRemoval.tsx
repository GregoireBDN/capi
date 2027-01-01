import { SNAPSHOT_WORDS } from '@capi/shared/account-values'
import type { SnapshotWords, valueRemoval } from '@capi/shared/account-values'
import { formatCalendarDate } from '@capi/shared/money'
import { QUESTIONS } from '@capi/shared/questions'
import { ConfirmDialog } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import type { SnapshotDto } from '#/api/types.gen'
import {
  afterSnapshotsChanged,
  removeSnapshot,
  snapshotErrorMessage,
} from '#/components/account-core'
import { RemoveStatementDialog } from '#/components/positions'
import { toast } from '#/lib/toast'

export type Removal = NonNullable<ReturnType<typeof valueRemoval>>

/** « Supprimer », or « Supprimer le relevé » for a value that comes from one. */
export const removalKey = (removal: Removal) => ({
  icon: Trash2Icon,
  label: removal === 'statement' ? 'Supprimer le relevé' : 'Supprimer',
  variant: 'danger' as const,
})

/** The question before a typed value, or the statement behind one, goes. */
export function RemovalDialog({
  removal,
  accountId,
  snapshot,
  words = SNAPSHOT_WORDS.value,
  open,
  onOpenChange,
  onRemoved,
}: {
  removal: Removal
  accountId: string
  snapshot: SnapshotDto
  words?: SnapshotWords
  open: boolean
  onOpenChange: (open: boolean) => void
  onRemoved: () => void
}) {
  const queryClient = useQueryClient()
  const day = formatCalendarDate(snapshot.date)
  const remove = useMutation({
    mutationFn: () => removeSnapshot(accountId, snapshot.date),
    onSuccess: async () => {
      toast.success(`${words.label} du ${day} ${words.removed}`)
      onRemoved()
      await afterSnapshotsChanged(queryClient)
    },
    onError: (error) => toast.error(snapshotErrorMessage(error)),
  })
  if (removal === 'statement')
    return (
      <RemoveStatementDialog
        accountId={accountId}
        asOf={snapshot.date}
        open={open}
        onOpenChange={onOpenChange}
        onRemoved={onRemoved}
      />
    )
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      question={QUESTIONS.value(words.named, day)}
      loading={remove.isPending}
      onConfirm={() => remove.mutate()}
    />
  )
}
