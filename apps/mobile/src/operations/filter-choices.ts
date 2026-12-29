import { pickableCategories } from '@capi/shared/categories'
import {
  KIND_GROUP_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { UNCATEGORIZED } from '@capi/shared/transaction-search'
import { CircleHelp, LayoutGrid } from 'lucide-react-native'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import type { Theme } from '#/lib/theme'
import type { ChoiceLine } from '#/ui/Choices'

/** The value of a list that filters nothing. */
export const ALL = 'all'
/** The accounts that hold operations: a bank's, a card entered by hand. */
const WITH_OPERATIONS = ['checking', 'savings', 'meal_voucher', 'gift_card']

/** « Tous les comptes », then each; an archived one only while chosen. */
export function accountChoices(
  accounts: readonly AccountDto[],
  theme: Theme,
  chosen?: string,
): ChoiceLine<string>[] {
  const shown = accounts.filter(
    ({ type, archivedAt, id }) =>
      WITH_OPERATIONS.includes(type) && (!archivedAt || id === chosen),
  )
  return [
    { value: ALL, label: 'Tous les comptes', icon: LayoutGrid },
    ...shown.map(({ id, name, type }) => ({
      value: id,
      label: name,
      icon: ACCOUNT_ICONS[type].icon,
      color: theme[ACCOUNT_ICONS[type].tone],
    })),
  ]
}

/** « Toutes les catégories », « Sans catégorie », then those of each kind. */
export function categoryChoices(
  categories: readonly CategoryDto[],
  theme: Theme,
  {
    chosen,
    kinds = TRANSACTION_KINDS,
  }: { chosen?: string; kinds?: readonly TransactionKind[] },
): ChoiceLine<string>[] {
  return [
    { value: ALL, label: 'Toutes les catégories', icon: LayoutGrid },
    {
      value: UNCATEGORIZED,
      label: 'Sans catégorie',
      icon: CircleHelp,
      color: theme.muted,
    },
    ...kinds.flatMap((kind) =>
      pickableCategories(categories, chosen)
        .filter((category) => category.kind === kind)
        .map(({ id, name, icon, color }) => ({
          value: id,
          label: name,
          note: kind === 'expense' ? undefined : KIND_GROUP_LABELS[kind],
          icon: categoryIcon(icon),
          color: color ?? theme.muted,
        })),
    ),
  ]
}
