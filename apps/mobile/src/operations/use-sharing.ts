import type { Sharing } from '@capi/shared/category-sharing'
import { editSharing } from '@capi/shared/edit-sharing'
import { shareValid } from '@capi/shared/shares'
import type { EditDraft } from '@capi/shared/transaction-draft'
import { signedCents } from '@capi/shared/transaction-edit'
import type { EditFields } from '@capi/shared/transaction-edit'
import type { TransactionDto } from '#/api/types.gen'
import { useCategoryShares } from '#/owed/category-shares'

/**
 * The operation as the fields have it now, what its option pages read, and
 * how it is shared (#1879): by hand, as its category always is, or « Juste
 * pour moi ».
 */
export function useSharing(
  item: TransactionDto,
  { fields, draft }: { fields: EditFields; draft: EditDraft },
): { now: TransactionDto; sharing: Sharing } {
  const shared = useCategoryShares()
  const now = {
    ...item,
    kind: fields.kind,
    amountCents: signedCents(fields) ?? item.amountCents,
    bookingDate: fields.date || item.bookingDate,
  }
  const edited = { ...now, categoryId: fields.categoryId || null }
  return { now, sharing: editSharing(draft, { saved: item, edited }, shared) }
}

/** The parts typed by hand leave someone nothing. */
export const badShares = (
  { sharedBy, share }: EditDraft,
  totalCents: number,
): boolean =>
  sharedBy === 'hand' &&
  share.people.length > 0 &&
  !shareValid(share, Math.abs(totalCents))
