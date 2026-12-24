import { parseEurosToCents } from './amounts'
import type { TransactionKind } from './transaction-labels'

/**
 * Splitting a transaction between categories (#357): the parts as typed,
 * what is left to allocate and what keeps a split from being saved.
 */

/** Parts of a split as cents per category, empty when not split. */
export function splitParts(item: {
  splits: readonly { categoryId: string; amountCents: number }[]
}) {
  return item.splits.map(({ categoryId, amountCents }) => ({
    categoryId,
    amountCents,
  }))
}

/**
 * Error of a split being edited, or null when it can be saved: at least two
 * parts, each with a category and an amount of the transaction's sign, summing
 * exactly to its amount (`remainingCents` = 0).
 */
export function splitError(
  totalCents: number,
  parts: readonly { categoryId: string; amountCents: number | null }[],
  kindOf: (categoryId: string) => TransactionKind | undefined = () => undefined,
): string | null {
  if (parts.length < 2) return 'Répartissez sur au moins deux catégories'
  if (parts.some((part) => !part.categoryId)) {
    return 'Choisissez une catégorie pour chaque part'
  }
  const transfers = parts.filter(
    (part) => kindOf(part.categoryId) === 'transfer',
  ).length
  if (transfers > 0 && transfers < parts.length) {
    return 'Un mouvement interne ne se mêle pas à des dépenses ou des revenus'
  }
  if (
    parts.some(
      (part) =>
        part.amountCents === null ||
        part.amountCents === 0 ||
        Math.sign(part.amountCents) !== Math.sign(totalCents),
    )
  ) {
    return 'Chaque part doit avoir un montant'
  }
  if (remainingCents(totalCents, parts) !== 0) {
    return 'Les parts doivent faire exactement le montant de l’opération'
  }
  return null
}

/**
 * Whether a part is a refund (#357): every part counts with its category's
 * kind (#368), so an incoming part filed in an expense category is deducted
 * from its spending, budget and envelope (as the API's `transaction_lines`
 * reads it).
 */
export function isRefundPart(
  item: { amountCents: number },
  categoryKind: TransactionKind | undefined,
): boolean {
  return item.amountCents > 0 && categoryKind === 'expense'
}

/** What is left to allocate: the amount minus the parts typed so far. */
export function remainingCents(
  totalCents: number,
  parts: readonly { amountCents: number | null }[],
): number {
  return parts.reduce(
    (left, part) => left - (part.amountCents ?? 0),
    totalCents,
  )
}

/** One part of a split as typed: its category, its amount without sign. */
export interface SplitPartDraft {
  categoryId: string
  amount: string
}

/**
 * The parts typed, in signed cents (the transaction's sign), null where an
 * amount is empty or not valid.
 */
export function typedSplitParts(
  parts: readonly SplitPartDraft[],
  totalCents: number,
): { categoryId: string; amountCents: number | null }[] {
  const sign = Math.sign(totalCents)
  return parts.map((part) => {
    const cents =
      part.amount.trim() === '' ? null : parseEurosToCents(part.amount)
    return {
      categoryId: part.categoryId,
      amountCents: cents === null ? null : cents * sign,
    }
  })
}

/**
 * What is wrong with the split of the draft, or null when it can be saved
 * (not split, or parts summing exactly to `totalCents`).
 */
export function draftSplitError(
  parts: readonly SplitPartDraft[],
  totalCents: number,
  categories: readonly { id: string; kind: TransactionKind }[],
): string | null {
  if (parts.length === 0) return null
  const kinds = new Map(categories.map((c) => [c.id, c.kind]))
  return splitError(totalCents, typedSplitParts(parts, totalCents), (id) =>
    kinds.get(id),
  )
}
