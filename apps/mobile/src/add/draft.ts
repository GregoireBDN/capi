import {
  defaultDirection,
  entryAccounts,
  isTransactional,
} from '@capi/shared/manual-entry'
import type { EntryKind, MoneyDirection } from '@capi/shared/manual-entry'
import { entryKinds } from '@capi/shared/category-sections'
import type { Person, ShareDraft } from '@capi/shared/shares'
import { EMPTY_SHARE } from '@capi/shared/shares'
import type {
  AccountDto,
  CategoryDto,
  ManualSuggestionsDto,
} from '#/api/types.gen'

/** What the panel holds until ✓; kept on the phone while it is open. */
export interface Draft {
  kind: EntryKind
  direction: MoneyDirection
  amount: string
  categoryId: string | null
  /** A category was tapped, or « Sans catégorie »: never a default one. */
  picked: boolean
  date: string
  accountId: string | null
  /** A transfer's other account (« Vers »). */
  toAccountId: string | null
  label: string
  isOneOff: boolean
  note: string
  /** Someone else paid: the owner owes them his part. */
  payer: Person | null
  /** How many shared that bill, the owner included; null once his part is typed. */
  partPeople: number | null
  partTyped: string
  /** « Chaque mois » (#1027), and from next month only (#1036). */
  monthly: boolean
  startsNext: boolean
  /** Who owes the owner a part of what he paid. */
  share: ShareDraft
  /** « Juste pour moi » (#1879), in a category always shared. */
  justForMe: boolean
}

export function newDraft(
  today: string,
  start: Partial<
    Pick<Draft, 'categoryId' | 'payer' | 'accountId' | 'kind'>
  > = {},
): Draft {
  const kind = start.kind ?? 'expense'
  return {
    kind,
    direction: defaultDirection(kind),
    amount: '',
    categoryId: start.categoryId ?? null,
    picked: Boolean(start.categoryId),
    date: today,
    accountId: start.accountId ?? null,
    toAccountId: null,
    label: '',
    isOneOff: false,
    note: '',
    payer: start.payer ?? null,
    partPeople: 2,
    partTyped: '',
    monthly: false,
    startsNext: false,
    share: EMPTY_SHARE,
    justForMe: false,
  }
}

/** Money received, not moved between the owner's accounts. */
export const isMoneyIn = ({
  kind,
  direction,
}: Pick<Draft, 'kind' | 'direction'>) =>
  direction === 'in' && kind !== 'transfer'

/** Money in filed in an expense category: a refund (#1834). */
export const isRefundDraft = ({ kind, direction }: Draft) =>
  kind === 'expense' && direction === 'in'

/** Something was typed: closing asks first, and the phone keeps it. */
export const isStarted = (draft: Draft) =>
  draft.amount !== '' || draft.label.trim() !== '' || draft.note.trim() !== ''

export interface Shortcut {
  /** A usual label, or null for a category on its own. */
  label: string | null
  category: CategoryDto
}

/** Four lines of two. */
const SHORTCUTS = 8
const HABITS = 4

/**
 * The web app's order: the usual labels, then the most used categories,
 * which money in leaves out: all of them are under its labels.
 */
export function shortcutsOf(
  categories: readonly CategoryDto[],
  suggestions: ManualSuggestionsDto | undefined,
  draft: Pick<Draft, 'kind' | 'direction'>,
): Shortcut[] {
  const moneyIn = isMoneyIn(draft)
  const kinds = entryKinds(draft.kind, moneyIn)
  const order = suggestions?.categoryIds ?? []
  const rank = (id: string) => {
    const at = order.indexOf(id)
    return at === -1 ? order.length : at
  }
  const all = categories
    .filter((own) => kinds.includes(own.kind) && !own.archivedAt)
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name))
  const habits = (suggestions?.items ?? [])
    .flatMap(({ label, categoryId }) => {
      const category = all.find(({ id }) => id === categoryId)
      return category ? [{ label, category }] : []
    })
    .slice(0, HABITS)
  if (moneyIn) return habits
  const rest = all
    .slice(0, SHORTCUTS - habits.length)
    .map((category) => ({ label: null, category }))
  return [...habits, ...rest]
}

/**
 * The accounts an entry can be on, the one it is on (the one tapped while
 * it is still offered, else the current account) and where a transfer can go.
 */
export function accountsOf(
  accounts: AccountDto[],
  draft: Pick<Draft, 'kind' | 'accountId' | 'toAccountId'>,
  category: CategoryDto | undefined,
) {
  const cash = accounts.filter(
    (account) => isTransactional(account) && !account.archivedAt,
  )
  const offered = (accountId: string) =>
    entryAccounts({
      kind: draft.kind,
      accountId,
      accounts,
      cashAccounts: cash,
      categorySlug: category?.slug,
    })
  const { accountChoices } = offered('')
  const account =
    accountChoices.find(({ id }) => id === draft.accountId) ??
    accountChoices.find(({ type }) => type === 'checking') ??
    accountChoices.at(0)
  const { toChoices } = offered(account?.id ?? '')
  return {
    accountChoices,
    account,
    toChoices,
    toAccount: toChoices.find(({ id }) => id === draft.toAccountId),
  }
}

/** Names one addition: sent again, the API writes it once. */
export function newKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  )
}
