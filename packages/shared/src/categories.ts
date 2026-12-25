import type { ApiRefusal } from './crypto-sources'
import { DEFAULT_CATEGORY_COLOR } from './palette'
import { plural } from './plural'
import type { TransactionKind } from './transaction-labels'

/**
 * Categories offered by a picker: archived ones are hidden, except the one
 * currently selected so an existing value still shows.
 */
export function pickableCategories<
  T extends { id: string; archivedAt: string | null },
>(categories: readonly T[], selectedId?: string | null): T[] {
  return categories.filter(
    (category) => !category.archivedAt || category.id === selectedId,
  )
}

/** What uses a category (#266). */
export interface CategoryUsage {
  transactions: number
  rules: number
  budgets: number
  recurringItems: number
}

/** "12 opérations, 1 règle et 3 objectifs de budget". */
export function describeUsage(usage: CategoryUsage): string {
  const parts = [
    usage.transactions > 0 &&
      plural(usage.transactions, 'opération', 'opérations'),
    usage.rules > 0 && plural(usage.rules, 'règle', 'règles'),
    usage.budgets > 0 &&
      plural(usage.budgets, 'objectif de budget', 'objectifs de budget'),
    usage.recurringItems > 0 &&
      plural(usage.recurringItems, 'abonnement', 'abonnements'),
  ].filter((part): part is string => typeof part === 'string')
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`
}

/** Something uses it: deleting it asks where its content goes. */
export function categoryInUse(usage: CategoryUsage): boolean {
  return (
    usage.transactions + usage.rules + usage.budgets + usage.recurringItems > 0
  )
}

/**
 * The type of a category used by transactions or budgets cannot change (the
 * API refuses it): locked also until its use is known.
 */
export function kindLocked(usage: CategoryUsage | undefined): boolean {
  return !usage || usage.transactions + usage.budgets > 0
}

/** The categories a deleted one's content can move to: same kind, in use. */
export function moveTargets<
  T extends { id: string; kind: TransactionKind; archivedAt: string | null },
>(categories: readonly T[], deleted: Pick<T, 'id' | 'kind'> | null): T[] {
  if (!deleted) return []
  return categories.filter(
    (category) =>
      category.kind === deleted.kind &&
      category.id !== deleted.id &&
      !category.archivedAt,
  )
}

/** A category as its editor holds it. */
export interface CategoryDraft<TIcon extends string = string> {
  name: string
  kind: TransactionKind
  color: string
  icon: TIcon | null
}

/** What changed only: an unused `kind` or `color` is never sent. */
export function categoryChanges<TIcon extends string>(
  category: Omit<CategoryDraft<TIcon>, 'color'> & { color: string | null },
  draft: CategoryDraft<TIcon>,
): Partial<CategoryDraft<TIcon>> {
  const body: Partial<CategoryDraft<TIcon>> = {}
  if (draft.name !== category.name) body.name = draft.name
  if (draft.kind !== category.kind) body.kind = draft.kind
  if (draft.color !== (category.color ?? DEFAULT_CATEGORY_COLOR))
    body.color = draft.color
  if (draft.icon !== category.icon) body.icon = draft.icon
  return body
}

/** Why the API refused a category, when it said so; null for any other failure. */
export function categoryRefusal(refusal: ApiRefusal | null): string | null {
  if (refusal?.status === 404) return 'Cette catégorie n’existe plus.'
  if (refusal?.status === 409) {
    return refusal.apiMessage?.includes('name')
      ? 'Une catégorie porte déjà ce nom.'
      : 'Cette catégorie est utilisée : choisissez où déplacer ses opérations.'
  }
  if (refusal?.status === 400) return 'Vérifiez les informations saisies.'
  return null
}
