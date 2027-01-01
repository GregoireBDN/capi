import type { TransactionDto } from '#/api/types.gen'
import { useCategoryShares } from '#/components/owed'
import { signedCents } from '@capi/shared/transaction-edit'
import type { EditFields } from '@capi/shared/transaction-edit'
import type { Sharing } from '@capi/shared/category-sharing'
import { editSharing } from '@capi/shared/edit-sharing'
import { EMPTY_SHARE, shareValid } from '@capi/shared/shares'
import type { EditDraft } from '@capi/shared/transaction-draft'

/** Nothing edited: nobody shares it. */
const NOT_SHARED: Sharing = { usual: null, share: EMPTY_SHARE, by: 'category' }

/** The card of a shared category (#1879), on an edit. */
export interface SharingCardProps {
  of: Sharing
  totalCents: number
  onMine: (mine: boolean) => void
}

interface EditPreview {
  preview: TransactionDto | undefined
  sharing: Sharing
  sharingCard: SharingCardProps | null
  shareError: boolean
}

/**
 * The transaction as the draft has it (#435): what the options' screens
 * show (its kind, amount, day and account as edited), and how it is shared.
 */
export function useEditPreview({
  item,
  draft,
  fields,
  split,
  onDraftChange,
}: {
  item: TransactionDto | undefined
  draft: EditDraft | null
  fields: EditFields
  split: boolean
  onDraftChange: (draft: EditDraft) => void
}): EditPreview {
  const shared = useCategoryShares()
  if (!item || !draft) {
    return {
      preview: undefined,
      sharing: NOT_SHARED,
      sharingCard: null,
      shareError: false,
    }
  }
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
  const edited = { ...preview, categoryId: fields.categoryId || null }
  const sharing = editSharing(draft, { saved: item, edited }, shared)
  return {
    preview,
    sharing,
    sharingCard: {
      of: sharing,
      totalCents: Math.abs(preview.amountCents),
      onMine: (mine) =>
        onDraftChange({ ...draft, sharedBy: mine ? 'mine' : 'category' }),
    },
    // Shared while editing (#359): every part positive, the owner's too.
    shareError:
      draft.sharedBy === 'hand' &&
      draft.share.people.length > 0 &&
      kind === 'expense' &&
      preview.amountCents < 0 &&
      !split &&
      !shareValid(draft.share, -preview.amountCents),
  }
}
