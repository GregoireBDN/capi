import { addDays } from './days'
import { formatCalendarDate } from './money'

/**
 * The rules of an operation entered by hand (#137), the same in the web app
 * and the phone app: its sign, its day, the accounts it can be on, what the
 * meal-voucher card pays.
 */

export type EntryKind = 'expense' | 'income' | 'transfer'
export type MoneyDirection = 'in' | 'out'

/** Error for the day chosen, or null when valid. */
export function dateErrorOf(date: string, today: string): string | null {
  if (date === '') return 'Indiquez une date'
  if (date > today) return 'La date ne peut pas être dans le futur'
  return null
}

/** Sign of the amount when the user did not choose one. */
export function defaultDirection(kind: EntryKind): MoneyDirection {
  return kind === 'income' ? 'in' : 'out'
}

/**
 * The side of an entry by hand called another kind: a revenue came in, an
 * expense takes back its own side (money in is then a refund, #1834), a
 * transfer keeps the one it has.
 */
export function directionAfterKind(
  kind: EntryKind,
  { own, current }: { own: MoneyDirection; current: MoneyDirection },
): MoneyDirection {
  if (kind === 'income') return 'in'
  return kind === 'expense' ? own : current
}

/** Income category of the meal-voucher card's credits (#298). */
export const MEAL_VOUCHER_CATEGORY_SLUG = 'meal_vouchers'

/** Meal vouchers pay at most 25 € a day (the legal cap, checked by the API). */
export const MEAL_VOUCHER_DAILY_CAP_CENTS = 2_500

/** Expense categories a meal-voucher card pays: « Payé avec » offers it. */
const VOUCHER_PAID_SLUGS: ReadonlySet<string> = new Set([
  'restaurants_cafes',
  'groceries',
])

/** Whether the meal-voucher card can pay (or be credited) this category. */
export function voucherFitsCategory(
  kind: EntryKind,
  slug: string | undefined,
): boolean {
  if (kind === 'transfer' || slug === undefined) return false
  return kind === 'expense'
    ? VOUCHER_PAID_SLUGS.has(slug)
    : slug === MEAL_VOUCHER_CATEGORY_SLUG
}

/** The card's day, said in words: « aujourd’hui », « hier », or its date. */
export function voucherWhenOf(day: string, today: string): string {
  if (day === today) return 'aujourd’hui'
  if (day === addDays(today, -1)) return 'hier'
  return `le ${formatCalendarDate(day)}`
}

/** « Payé avec », « Crédité sur » or « Compte ». */
export function accountTitleOf(
  { kind, direction }: { kind: EntryKind; direction: MoneyDirection },
  { canShare, transferAdd }: { canShare: boolean; transferAdd: boolean },
): string {
  // A refund is money in too (#1834).
  if (kind === 'income' || (kind === 'expense' && direction === 'in'))
    return 'Crédité sur'
  if (kind === 'expense') return canShare ? 'Payé par' : 'Payé avec'
  return transferAdd ? 'Depuis' : 'Compte'
}

/** What `signHintOf` reads. */
interface SignHintInput {
  kind: EntryKind
  direction: MoneyDirection
  /** Adding a transfer: its two accounts, once chosen. */
  transfer: { from?: string; to?: string } | null
  /** The category's name, once known. */
  categoryName: string | null
}

/** What the sign means, when it is not the kind's own (or a transfer). */
export function signHintOf({
  kind,
  direction,
  transfer,
  categoryName,
}: SignHintInput): string | null {
  if (transfer) {
    return transfer.from && transfer.to
      ? `De ${transfer.from} vers ${transfer.to}`
      : 'D’un compte à l’autre : les deux se choisissent dans les détails'
  }
  if (kind === 'transfer') {
    return direction === 'in' ? 'Entre sur le compte' : 'Sort du compte'
  }
  if (direction === defaultDirection(kind)) return null
  return kind === 'expense'
    ? `Un remboursement : déduit de ${categoryName || 'ses dépenses'}`
    : `Un revenu rendu : déduit de ${categoryName || 'ses revenus'}`
}

/** What of an account these rules read. */
interface EntryAccount {
  id: string
  type: string
  archivedAt: string | null
}

/**
 * Accounts with transactions: checking and savings (bank exports), the
 * meal-voucher card (entered by hand, #298) and gift cards (#941).
 */
export function isTransactional(account: { type: string }): boolean {
  return ['checking', 'savings', 'meal_voucher', 'gift_card'].includes(
    account.type,
  )
}

/**
 * The accounts offered: « Payé avec » (the card only where it pays, or
 * already chosen) and, adding a transfer (#398, the owner's request),
 * « Depuis » one of the owner's cash accounts, « Vers » any other open one.
 */
export function entryAccounts<TAccount extends EntryAccount>({
  kind,
  accountId,
  accounts,
  cashAccounts,
  categorySlug,
}: {
  kind: EntryKind
  accountId: string
  accounts: readonly TAccount[]
  cashAccounts: readonly TAccount[]
  categorySlug: string | undefined
}): { accountChoices: TAccount[]; toChoices: TAccount[] } {
  const voucherFits = voucherFitsCategory(kind, categorySlug)
  const accountChoices = cashAccounts.filter(
    (account) =>
      account.id === accountId ||
      (account.type === 'meal_voucher'
        ? voucherFits
        : // A gift card pays for anything (#941), and takes nothing else.
          account.type !== 'gift_card' || kind === 'expense'),
  )
  const toChoices = accounts.filter(
    (account) =>
      !account.archivedAt &&
      account.type !== 'crypto' &&
      account.type !== 'meal_voucher' &&
      account.type !== 'gift_card' &&
      account.id !== accountId,
  )
  return { accountChoices, toChoices }
}
