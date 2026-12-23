import type { TransactionKind } from './transaction-labels'

/** What these rules read of the API's `CategoryDto`. */
export interface RowCategory<TIcon = string | null> {
  id: string
  slug: string
  name: string
  color: string | null
  icon: TIcon
  kind: TransactionKind
}

/** What a change may touch of the API's `TransactionDto`. */
export interface EditableRow<TIcon = string | null> {
  categoryId: string | null
  category: RowCategory<TIcon> | null
  ruleId: string | null
  kind: TransactionKind
  needsReview: boolean
  isOneOff: boolean
  note: string | null
  counterpartAccountId: string | null
  counterpartAccountName: string | null
}

/** The changes of the API's `UpdateTransactionDto`, but a rule's. */
export type RowChanges = Partial<
  Pick<
    EditableRow,
    | 'categoryId'
    | 'kind'
    | 'needsReview'
    | 'isOneOff'
    | 'note'
    | 'counterpartAccountId'
  >
>

/**
 * The transaction as the API will return it after `changes`, for optimistic
 * updates. Mirrors `TransactionsService.resolveChanges`: a category files it
 * by hand (rule cleared), gives it the category's kind (#368: a categorized
 * transaction always has it) and takes it out of review unless
 * `needsReview` is sent; a kind alone is for an uncategorized one.
 */
export function applyChanges<TIcon, T extends EditableRow<TIcon>>(
  item: T & EditableRow<TIcon>,
  changes: RowChanges,
  categoriesById: ReadonlyMap<string, RowCategory<TIcon>>,
  /** Account names, to show a new transfer link at once (#296). */
  accountNames: ReadonlyMap<string, string> = new Map(),
): T {
  const next = { ...item }
  if (changes.categoryId !== undefined) {
    next.ruleId = null
    if (changes.categoryId === null) {
      next.categoryId = null
      next.category = null
      if (changes.kind !== undefined) next.kind = changes.kind
      if (changes.needsReview !== undefined) {
        next.needsReview = changes.needsReview
      }
    } else {
      const category = categoriesById.get(changes.categoryId)
      next.categoryId = changes.categoryId
      next.category = category
        ? {
            id: category.id,
            slug: category.slug,
            name: category.name,
            color: category.color,
            icon: category.icon,
            kind: category.kind,
          }
        : null
      next.kind = category?.kind ?? changes.kind ?? item.kind
      next.needsReview = changes.needsReview ?? false
    }
  } else {
    if (changes.kind !== undefined && item.categoryId === null) {
      next.kind = changes.kind
    }
    if (changes.needsReview !== undefined) {
      next.needsReview = changes.needsReview
    }
  }
  if (changes.isOneOff !== undefined) next.isOneOff = changes.isOneOff
  if (changes.note !== undefined) next.note = changes.note?.trim() || null
  // Only transfers are linked to another account.
  if (next.kind !== 'transfer') {
    next.counterpartAccountId = null
    next.counterpartAccountName = null
  } else if (changes.counterpartAccountId !== undefined) {
    next.counterpartAccountId = changes.counterpartAccountId
    next.counterpartAccountName =
      changes.counterpartAccountId === null
        ? null
        : (accountNames.get(changes.counterpartAccountId) ?? null)
  }
  return next
}

/** What grouping reads of an operation. */
interface DayItem {
  bookingDate: string
  kind: TransactionKind
  amountCents: number
}

export interface DayGroup<T extends DayItem = DayItem> {
  date: string
  items: T[]
  /** Net of the day's loaded transactions, transfers excluded. */
  totalCents: number
  /** False when the day only holds transfers (no total to show). */
  hasTotal: boolean
}

/**
 * Consecutive transactions of the same booking date, in list order (the list
 * is sorted by date when grouped). Totals only cover what is loaded.
 */
export function groupByDay<T extends DayItem>(
  items: readonly T[],
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  for (const item of items) {
    let group = groups.at(-1)
    if (!group || group.date !== item.bookingDate) {
      group = {
        date: item.bookingDate,
        items: [],
        totalCents: 0,
        hasTotal: false,
      }
      groups.push(group)
    }
    group.items.push(item)
    if (item.kind !== 'transfer') {
      group.totalCents += item.amountCents
      group.hasTotal = true
    }
  }
  return groups
}

/** A change that takes a transaction out of « À revoir » (#322). */
export function leavesReview(
  changes: Pick<RowChanges, 'categoryId' | 'needsReview'>,
): boolean {
  return (
    changes.needsReview === false ||
    (changes.categoryId != null && changes.needsReview === undefined)
  )
}
