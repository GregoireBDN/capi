import { APP_TIME_ZONE, currentDay } from './calendar'
import type { EntryKind } from './manual-entry'
import { formatShortDay } from './period'
import { displayLabel } from './transaction-labels'

/**
 * What a phone keeps, encrypted, to open Capi and add an expense without a
 * connection (#1294, #1295 on the web, #1353 in the phone app). Everything
 * is copied field by field from the API's answers, never computed on the
 * phone, so a new field of the API is never kept unseen.
 */

/** A category as adding shows it. */
export interface KeptCategory<TIcon = string> {
  id: string
  slug: string
  name: string
  kind: EntryKind
  color: string | null
  icon: TIcon | null
}

/** An account adding can pay with: its name and type, never a balance. */
export interface KeptAccount<TType = string> {
  id: string
  name: string
  type: TType
}

/** A checking account and its balance, as it was when read. */
export interface KeptBalance {
  id: string
  name: string
  balanceCents: number | null
}

/** A budget the dashboard tracks. */
export interface KeptBudget<TIcon = string> {
  categoryId: string
  name: string
  color: string | null
  icon: TIcon | null
  targetCents: number
  spentCents: number
  remainingCents: number
  paceCents: number
  aheadOfPace: boolean
}

/** One operation of the month, read only. */
export interface KeptOperation<TIcon = string> {
  id: string
  bookingDate: string
  amountCents: number
  kind: EntryKind
  /** As the list shows it: the merchant, or the bank's label. */
  label: string
  category: Pick<KeptBudget<TIcon>, 'name' | 'color' | 'icon'> | null
  /** Split between several categories: `category` is then null. */
  split: boolean
}

/**
 * The checking accounts' balances, the tracked budgets and the month's
 * operations, as they were at `at`. Never savings, investments, notes,
 * shares or contacts.
 */
export interface KeptFigures<TIcon = string> {
  /** When they were read, in milliseconds. */
  at: number
  /** The month (`YYYY-MM`) of the budgets and operations. */
  month: string
  accounts: KeptBalance[]
  budgets: KeptBudget<TIcon>[]
  operations: KeptOperation<TIcon>[]
}

/** What adding an expense shows: names, icons and colours only. */
export interface AddLists<TIcon = string, TType = string> {
  categories: KeptCategory<TIcon>[]
  accounts: KeptAccount<TType>[]
  /** The ids of the categories used most, first. */
  mostUsed: { expense: string[]; income: string[] }
  /** Missing until they were read once. */
  figures?: KeptFigures<TIcon>
}

/** A gift card pays up to what is left on it, which is not kept. */
const NO_BALANCE_NEEDED: readonly string[] = [
  'checking',
  'savings',
  'meal_voucher',
]

/** Picks what is kept of the lists adding offers. */
export function addListsOf<TIcon, TType extends string>(
  categories: readonly (KeptCategory<TIcon> & { archivedAt: string | null })[],
  accounts: readonly (KeptAccount<TType> & { archivedAt: string | null })[],
  mostUsed: AddLists['mostUsed'],
): AddLists<TIcon, TType> {
  return {
    categories: categories
      .filter((category) => !category.archivedAt)
      .map(({ id, slug, name, kind, color, icon }) => ({
        id,
        slug,
        name,
        kind,
        color,
        icon,
      })),
    accounts: accounts
      .filter(
        (account) =>
          !account.archivedAt && NO_BALANCE_NEEDED.includes(account.type),
      )
      .map(({ id, name, type }) => ({ id, name, type })),
    mostUsed,
  }
}

export function checkingOf(
  accounts: readonly (KeptBalance & { type: string })[],
): KeptBalance[] {
  return accounts
    .filter(({ type }) => type === 'checking')
    .map(({ id, name, balanceCents }) => ({ id, name, balanceCents }))
}

export function budgetOf<TIcon>(line: KeptBudget<TIcon>): KeptBudget<TIcon> {
  return {
    categoryId: line.categoryId,
    name: line.name,
    color: line.color,
    icon: line.icon,
    targetCents: line.targetCents,
    spentCents: line.spentCents,
    remainingCents: line.remainingCents,
    paceCents: line.paceCents,
    aheadOfPace: line.aheadOfPace,
  }
}

export function operationOf<TIcon>(item: {
  id: string
  bookingDate: string
  amountCents: number
  kind: EntryKind
  rawLabel: string
  merchant: string | null
  splits: readonly unknown[]
  category: Pick<KeptBudget<TIcon>, 'name' | 'color' | 'icon'> | null
}): KeptOperation<TIcon> {
  const split = item.splits.length > 0
  const category = split ? null : item.category
  return {
    id: item.id,
    bookingDate: item.bookingDate,
    amountCents: item.amountCents,
    kind: item.kind,
    label: displayLabel(item),
    category: category && {
      name: category.name,
      color: category.color,
      icon: category.icon,
    },
    split,
  }
}

/** Kept figures older than this are read again when Capi comes back. */
export const FIGURES_FRESH_MS = 5 * 60_000

const hour = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: APP_TIME_ZONE,
})

/** When figures were read: « 8:31 » today, « 22 déc. » before. */
export function keptTime(at: number, now: Date = new Date()): string {
  const read = new Date(at)
  const day = currentDay(read)
  const today = currentDay(now)
  if (day !== today) return formatShortDay(day, today.slice(0, 4))
  return hour.format(read).replace(/^0/, '')
}

/** « à 8:31 » today, « au 22 déc. » before: beside the figure it dates. */
export function keptSince(at: number, now: Date = new Date()): string {
  const time = keptTime(at, now)
  return `${time.includes(':') ? 'à' : 'au'} ${time}`
}
