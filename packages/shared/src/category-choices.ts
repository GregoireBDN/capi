/**
 * The few categories proposed for an operation (« À faire », #1868), the
 * likeliest first: the one it already has, the one this merchant always
 * goes to, then the most used lately. « Autre » opens every category.
 */
import { searchable } from './category-sections'
import type { TransactionKind } from './transaction-labels'

/** `GET /transactions/manual/suggestions`: usual labels, usual categories. */
export interface CategoryHabits {
  items: readonly { label: string; categoryId: string | null }[]
  categoryIds: readonly string[]
}

interface ChoiceCategory {
  id: string
  kind: TransactionKind
  archivedAt?: string | null
}

export const CHOICES = 3

export function categoryChoices<TCategory extends ChoiceCategory>({
  label,
  categoryId,
  kind,
  habits,
  categories,
}: {
  /** The merchant, as shown. */
  label: string
  categoryId: string | null
  /** Money out or money in. */
  kind: TransactionKind
  habits: CategoryHabits | undefined
  /** Every category, in its order. */
  categories: readonly TCategory[]
}): TCategory[] {
  const merchant = searchable(label)
  const habit = habits?.items.find(
    (item) => searchable(item.label) === merchant,
  )
  const byId = new Map(categories.map((category) => [category.id, category]))
  const ofKind = categories.filter((category) => category.kind === kind)
  const ranked = [
    categoryId,
    habit?.categoryId,
    ...(habits?.categoryIds ?? []),
    ...ofKind.map(({ id }) => id),
  ]
  const chosen = new Map<string, TCategory>()
  for (const id of ranked) {
    const category = id ? byId.get(id) : undefined
    if (!category || category.archivedAt) continue
    // Its own category stays whatever its kind.
    if (category.kind !== kind && id !== categoryId) continue
    chosen.set(category.id, category)
    if (chosen.size === CHOICES) break
  }
  return [...chosen.values()]
}
