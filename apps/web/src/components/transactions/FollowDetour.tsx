import type { TransactionDto } from '#/api/types.gen'
import { FollowScreen } from '#/components/subscriptions'
import type { EditDraft } from '@capi/shared/transaction-draft'

/** « Abonnement » (#784, #1263): what it chooses goes in the draft. */
export function FollowDetour({
  item,
  draft,
  onDraftChange,
  onDone,
}: {
  item: TransactionDto
  draft: EditDraft
  onDraftChange: (draft: EditDraft) => void
  /** Back to « Options ». */
  onDone: () => void
}) {
  return (
    <FollowScreen
      item={item}
      value={{
        cadence: draft.recurringCadence,
        termMonths: draft.prepaidTermMonths,
      }}
      onChange={({ cadence, termMonths }) => {
        onDraftChange({
          ...draft,
          recurringCadence: cadence,
          prepaidTermMonths: termMonths,
        })
        onDone()
      }}
    />
  )
}
