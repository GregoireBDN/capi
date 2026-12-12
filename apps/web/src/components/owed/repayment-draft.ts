import type {
  AdvanceItemDto,
  SaveTransactionEditDto,
  TransactionDto,
} from '#/api/types.gen'

/** One item a transfer repays, chosen in « On me rembourse » / « Je rembourse ». */
export interface RepaymentLinkItem {
  receivableId: string
  amountCents: number
  /** Who owes it, and what, to say it before saving. */
  contactName: string
  label: string
}

/** A shared charge still to come this money in pays ahead (#1038). */
export interface AdvanceDraftItem extends AdvanceItemDto {
  /** The charge's name and whose share it is, to say it before saving. */
  name: string
  contactName: string
}

/** What the repayment screen changes: links to drop, items to link. */
export interface RepaymentDraft {
  /** Repayments linked now (`repayments[].id`) to unlink. */
  unlink: string[]
  /** Items to link, with the part of a split transfer they go on. */
  link: { splitId?: string; items: RepaymentLinkItem[] } | null
  /** Advances paid with it (`advances[].id` of its options) to unlink. */
  unlinkAdvances: string[]
  /** Shared charges still to come it pays ahead (#1038). */
  advance: { splitId?: string; items: AdvanceDraftItem[] } | null
}

export const NO_REPAYMENT_CHANGE: RepaymentDraft = {
  unlink: [],
  link: null,
  unlinkAdvances: [],
  advance: null,
}

type RepaymentsBody = NonNullable<SaveTransactionEditDto['repayments']>

/** The `repayments` of the editor's save, or undefined when unchanged. */
export function repaymentBody({
  unlink,
  link,
  unlinkAdvances,
  advance,
}: RepaymentDraft): RepaymentsBody | undefined {
  if (!unlink.length && !link && !unlinkAdvances.length && !advance) {
    return undefined
  }
  return {
    ...(unlink.length > 0 ? { unlink } : {}),
    ...(link
      ? {
          link: {
            ...(link.splitId ? { splitId: link.splitId } : {}),
            items: link.items.map(({ receivableId, amountCents }) => ({
              receivableId,
              amountCents,
            })),
          },
        }
      : {}),
    ...(unlinkAdvances.length > 0 ? { unlinkAdvances } : {}),
    ...(advance
      ? {
          advance: {
            ...(advance.splitId ? { splitId: advance.splitId } : {}),
            items: advance.items.map(
              ({ recurringItemId, month, amountCents }) => ({
                recurringItemId,
                month,
                amountCents,
              }),
            ),
          },
        }
      : {}),
  }
}

/**
 * The `repayments` putting back what an edit linked or unlinked, or null
 * when it cannot be undone: a change to what was paid ahead (#1038), whose
 * new links the saved transaction does not list.
 */
export function repaymentUndo(
  previous: TransactionDto,
  edit: RepaymentsBody,
  saved: TransactionDto,
): RepaymentsBody | null {
  if (edit.advance || edit.unlinkAdvances?.length) return null
  const before = new Set(previous.repayments.map((r) => r.id))
  const after = new Set(saved.repayments.map((r) => r.id))
  const added = saved.repayments.filter((r) => !before.has(r.id))
  const removed = previous.repayments.filter((r) => !after.has(r.id))
  return {
    ...(added.length > 0 ? { unlink: added.map((r) => r.id) } : {}),
    ...(removed.length > 0
      ? {
          link: {
            ...(removed[0].splitId ? { splitId: removed[0].splitId } : {}),
            items: removed.map((r) => ({
              receivableId: r.receivableId,
              amountCents: r.amountCents,
            })),
          },
        }
      : {}),
  }
}
