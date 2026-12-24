import type { TransactionDto } from '#/api/types.gen'
import { signedCents } from '@capi/shared/transaction-edit'
import type { EditFields } from '@capi/shared/transaction-edit'
import { shareValid } from '@capi/shared/shares'
import type { EditDraft } from '@capi/shared/transaction-draft'

/**
 * The transaction as the draft has it (#435): what the options' screens
 * show (its kind, amount, day and account as edited).
 */
export function editPreview({
  item,
  draft,
  fields,
  split,
}: {
  item: TransactionDto | undefined
  draft: EditDraft | null
  fields: EditFields
  split: boolean
}): { preview: TransactionDto | undefined; shareError: boolean } {
  if (!item || !draft) return { preview: undefined, shareError: false }
  const { kind, date, accountId } = fields
  // Paid by someone else (#359): no account of the owner's.
  const ownAccount = item.paidByContactName === null && accountId
  const preview = {
    ...item,
    kind,
    amountCents: signedCents(fields) ?? item.amountCents,
    bookingDate: date || item.bookingDate,
    accountId: ownAccount || item.accountId,
  }
  return {
    preview,
    // Shared while editing (#359): every part positive, the owner's too.
    shareError:
      draft.share.people.length > 0 &&
      kind === 'expense' &&
      preview.amountCents < 0 &&
      !split &&
      !shareValid(draft.share, -preview.amountCents),
  }
}
