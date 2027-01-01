import { byAfter, sharedByOf, usualShareOf } from './category-sharing'
import type { Sharing } from './category-sharing'
import { EMPTY_SHARE } from './shares'
import type { ShareDraft } from './shares'
import type { DraftRow, EditDraft } from './transaction-draft'
import { typedSplitParts } from './transaction-split'
import type { SharedCategory } from './usual-share'

/** The expense as edited: where it is filed, its amount and its day. */
interface EditedExpense {
  kind: string
  accountId: string | null
  categoryId: string | null
  amountCents: number
  bookingDate: string
}

/** Its lines, or the parts of its split. */
function linesOf(
  splits: readonly { categoryId: string; amountCents: number | null }[],
  { categoryId, amountCents }: EditedExpense,
) {
  const lines = splits.length > 0 ? splits : [{ categoryId, amountCents }]
  return lines.map((line) => ({
    categoryId: line.categoryId,
    amountCents: Math.abs(line.amountCents ?? 0),
  }))
}

/**
 * How the expense being edited is shared (#1879). What its category made
 * on it stays as it was made while its amount, its categories and its day
 * do; changed, the category's parts of today show, as the save makes them.
 */
export function editSharing(
  draft: EditDraft,
  { saved, edited }: { saved: DraftRow & EditedExpense; edited: EditedExpense },
  shared: readonly SharedCategory[],
): Sharing {
  const by = draft.sharedBy
  const lines = linesOf(
    typedSplitParts(draft.splits, edited.amountCents),
    edited,
  )
  const usual =
    edited.kind === 'expense' &&
    edited.amountCents < 0 &&
    edited.accountId !== null
      ? usualShareOf(shared, lines, edited.bookingDate)
      : null
  if (by === 'hand') return { usual, share: draft.share, by }
  if (by === 'mine') return { usual, share: EMPTY_SHARE, by }
  const same =
    sharedByOf(saved) === 'category' &&
    saved.bookingDate === edited.bookingDate &&
    JSON.stringify(linesOf(saved.splits, saved)) === JSON.stringify(lines)
  return { usual, share: same ? draft.share : (usual ?? EMPTY_SHARE), by }
}

/** The draft once the people sharing it were changed by hand. */
export const withShare = (
  draft: EditDraft,
  share: ShareDraft,
  { usual, saved }: { usual: ShareDraft | null; saved: DraftRow },
): EditDraft => ({ ...draft, share, sharedBy: byAfter(share, usual, saved) })
