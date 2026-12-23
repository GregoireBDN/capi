import { typedAmount } from '@capi/shared/amounts'
import type {
  AccountDto,
  CategoryDto,
  ManualSuggestionsDto,
} from '#/api/types.gen'

/** What the panel holds until ✓. */
export interface Draft {
  amount: string
  categoryId: string | null
  date: string
  accountId: string | null
  label: string
  isOneOff: boolean
  note: string
}

export interface Shortcut {
  /** A usual label, or null for a category on its own. */
  label: string | null
  category: CategoryDto
}

/**
 * What the amount field keeps of `text`, without the zeros typed before a
 * figure (« 05 » is « 5 »); null when it is not an amount.
 */
export function amountText(text: string): string | null {
  return typedAmount(text)?.replace(/^0+(?=\d)/, '') ?? null
}

const SHORTCUTS = 8
const HABITS = 4

/** The web app's order: the usual labels, then the most used categories. */
export function shortcutsOf(
  categories: CategoryDto[],
  suggestions: ManualSuggestionsDto | undefined,
): { shortcuts: Shortcut[]; all: CategoryDto[] } {
  const order = suggestions?.categoryIds ?? []
  const rank = (id: string) => {
    const at = order.indexOf(id)
    return at === -1 ? order.length : at
  }
  const all = categories
    .filter(({ kind, archivedAt }) => kind === 'expense' && !archivedAt)
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name))
  const habits = (suggestions?.items ?? [])
    .flatMap(({ label, categoryId }) => {
      const category = all.find(({ id }) => id === categoryId)
      return category ? [{ label, category }] : []
    })
    .slice(0, HABITS)
  const rest = all
    .slice(0, SHORTCUTS - habits.length)
    .map((category) => ({ label: null, category }))
  return { shortcuts: [...habits, ...rest], all }
}

const VOUCHER_SLUGS = ['restaurants_cafes', 'groceries']

/** The accounts an expense can be paid with. */
export function payingAccounts(
  accounts: AccountDto[],
  category: CategoryDto | undefined,
): AccountDto[] {
  return accounts.filter(
    ({ type, archivedAt }) =>
      !archivedAt &&
      (['checking', 'savings', 'gift_card'].includes(type) ||
        (type === 'meal_voucher' &&
          VOUCHER_SLUGS.includes(category?.slug ?? ''))),
  )
}

/** Names one addition: sent again, the API writes it once. */
export function newKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  )
}
