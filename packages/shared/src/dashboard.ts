/**
 * The dashboard's elements (#495) as both apps read them: which exist, what
 * each may be set to, and what a saved layout shows. Each app adds its own
 * icons and draws them.
 */
import { formatShortMonth } from './calendar'
import { addDays } from './days'
import { moduleOfDashboardCard } from './modules'
import type { ModuleId } from './modules'

export type ElementType =
  | 'todo'
  | 'left_to_spend'
  | 'tracked_budgets'
  | 'month_flows'
  | 'upcoming_debits'
  | 'forecast'
  | 'balances'
  | 'net_worth'
  | 'owed'
  | 'envelopes'
  | 'investments'

export type AccountKind =
  | 'checking'
  | 'savings'
  | 'meal_voucher'
  | 'gift_card'
  | 'brokerage'
  | 'securities'
  | 'life_insurance'
  | 'employee_savings'
  | 'crypto'

/** One element of a saved layout, as the API gives it. */
export interface DashboardElement {
  type: ElementType
  hidden: boolean
  accountIds: string[] | null
  envelopeIds: string[] | null
  categoryIds?: string[] | null
  settings: {
    upcomingDays?: 7 | 30
    owedSide?: 'both' | 'owed_to_me' | 'i_owe'
    balancesSort?: 'order' | 'desc' | 'asc'
  }
}

export interface ElementRule {
  /** One or two words. */
  name: string
  /** The accounts it can show, when it shows accounts. */
  accountTypes?: readonly AccountKind[]
  /** It shows envelopes (all of them or the chosen ones). */
  envelopes?: boolean
  /** It shows budget lines (the tracked ones or the chosen ones, #495). */
  budgets?: boolean
}

const BANK: readonly AccountKind[] = ['checking', 'savings']
const INVESTMENTS: readonly AccountKind[] = [
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
  'crypto',
]
const EVERY: readonly AccountKind[] = [
  'checking',
  'savings',
  'meal_voucher',
  ...INVESTMENTS,
]

export const ELEMENT_RULES: Record<ElementType, ElementRule> = {
  todo: { name: 'À faire' },
  left_to_spend: { name: 'Reste à dépenser' },
  tracked_budgets: { name: 'Budgets suivis', budgets: true },
  month_flows: { name: 'Le mois' },
  upcoming_debits: { name: 'Prélèvements', accountTypes: BANK },
  forecast: { name: 'Fin de mois', accountTypes: BANK },
  balances: { name: 'Soldes', accountTypes: EVERY },
  net_worth: { name: 'Patrimoine', accountTypes: EVERY },
  owed: { name: 'Argent dû' },
  envelopes: { name: 'Enveloppes', envelopes: true },
  investments: { name: 'Placements', accountTypes: INVESTMENTS },
}

/**
 * Types still valid in a saved layout but never drawn nor offered: « À
 * faire » (#949) and « Reste à dépenser » / « Fin de mois » (the owner,
 * 2026-12-11, « A · Budgets seuls »: the budgets already say what is left,
 * and a forecast built on late statements read wrong).
 */
export const RETIRED: ReadonlySet<ElementType> = new Set([
  'todo',
  'left_to_spend',
  'forecast',
])

/** Offered in « Personnaliser »: never a retired type. */
export const CATALOGUE_ORDER: ElementType[] = [
  'tracked_budgets',
  'month_flows',
  'upcoming_debits',
  'balances',
  'net_worth',
  'owed',
  'envelopes',
  'investments',
]

type IsOn = (id: ModuleId) => boolean

/**
 * Whether the element shows (ADR 0013, #982): never while its module is
 * off. A hidden element stays in the saved layout, so it comes back in its
 * place when the module is switched on again.
 */
export function isElementShown(type: ElementType, isOn: IsOn): boolean {
  const module = moduleOfDashboardCard(type)
  return module === undefined || isOn(module)
}

/** A new element as the catalogue adds it: all accounts. */
export function newElement(type: ElementType): DashboardElement {
  return {
    type,
    hidden: false,
    accountIds: null,
    envelopeIds: null,
    categoryIds: null,
    settings: {},
  }
}

/** Today's dashboard: while no layout can be read, and what « Par défaut » brings back. */
export const defaultElements = (): DashboardElement[] =>
  (['tracked_budgets', 'net_worth'] as const).map(newElement)

/** The elements with something to set: their accounts, envelopes, budgets or own choices. */
export function hasSettings(type: ElementType): boolean {
  const rule = ELEMENT_RULES[type]
  return (
    Boolean(rule.accountTypes) ||
    Boolean(rule.envelopes) ||
    Boolean(rule.budgets) ||
    type === 'owed'
  )
}

/** What a page draws of a layout, in its order. */
export function shownElements<T extends DashboardElement>(
  widgets: readonly T[],
  isOn: IsOn,
): T[] {
  return widgets.filter(
    (widget) =>
      !widget.hidden &&
      !RETIRED.has(widget.type) &&
      isElementShown(widget.type, isOn),
  )
}

/**
 * The saved layout as « Personnaliser » edits it (#982): the elements
 * shown, and those of switched-off modules, neither listed nor offered,
 * kept after the others when it saves. A retired element is neither listed
 * nor kept.
 */
export function editedLayout<T extends DashboardElement>(
  widgets: readonly T[],
  isOn: IsOn,
): { saved: T[]; unseen: T[] } {
  const kept = widgets.filter((widget) => !RETIRED.has(widget.type))
  return {
    saved: kept.filter((widget) => isElementShown(widget.type, isOn)),
    unseen: kept.filter((widget) => !isElementShown(widget.type, isOn)),
  }
}

/** The catalogue's elements not on the dashboard yet, of modules on. */
export function missingElements(
  placed: ReadonlySet<ElementType>,
  unseen: readonly { type: ElementType }[],
  isOn: IsOn,
): ElementType[] {
  return CATALOGUE_ORDER.filter(
    (type) =>
      !placed.has(type) &&
      !unseen.some((widget) => widget.type === type) &&
      isElementShown(type, isOn),
  )
}

/* ---------------------------------------------------------------------------
 * What an element shows of a list
 * ------------------------------------------------------------------------- */

/** The chosen categories' lines in the chosen order; one without a budget this month is left out. */
export function pickLines<T extends { categoryId: string }>(
  items: T[],
  ids: string[],
): T[] {
  return ids.flatMap((id) => items.find((item) => item.categoryId === id) ?? [])
}

/** The accounts an element shows: the chosen ones in their order, or every one it takes. */
export function pickAccounts<T extends { id: string }>(
  accounts: T[],
  chosen: string[] | null,
): T[] {
  if (chosen === null) return accounts
  const byId = new Map(accounts.map((account) => [account.id, account]))
  return chosen.flatMap((id) => byId.get(id) ?? [])
}

/** A choice's items as its list shows them: the chosen ones in their order, then the hidden ones. */
export function chosenFirst<T extends { id: string }>(
  items: T[],
  value: string[] | null,
): T[] {
  if (value === null) return items
  return [
    ...value.flatMap((id) => items.find((item) => item.id === id) ?? []),
    ...items.filter((item) => !value.includes(item.id)),
  ]
}

/**
 * What a choice saves: all shown in the usual order is « all » (`null`, so
 * a new account shows by itself); else the shown ones, in the list's order.
 */
export function chosenIds<T extends { id: string }>(
  items: T[],
  ordered: T[],
  isShown: (id: string) => boolean,
): string[] | null {
  const ids = ordered.map((item) => item.id).filter(isShown)
  const usual = items.map((item) => item.id).join()
  return ids.length === items.length && ids.join() === usual ? null : ids
}

/* ---------------------------------------------------------------------------
 * Soldes
 * ------------------------------------------------------------------------- */

const BALANCE_SECTIONS: readonly {
  id: string
  title: string
  types: readonly AccountKind[]
}[] = [
  {
    id: 'cash',
    title: 'Liquidités',
    types: ['checking', 'savings', 'meal_voucher', 'gift_card'],
  },
  {
    id: 'investments',
    title: 'Placements',
    types: ['brokerage', 'securities', 'life_insurance', 'employee_savings'],
  },
  { id: 'crypto', title: 'Crypto', types: ['crypto'] },
]

/**
 * The accounts « Soldes » lists: not the investments « Placements » already
 * shows on the same dashboard (the owner, 2026-12-26, « A · Chacun son
 * rôle »: listed twice, they read as a duplicate). Without « Placements » on
 * the dashboard, every account stays.
 */
export function withoutPlacements<T extends { id: string; type: AccountKind }>(
  accounts: T[],
  shown: readonly Pick<DashboardElement, 'type' | 'accountIds'>[],
): T[] {
  const placements = shown.find((element) => element.type === 'investments')
  if (!placements) return accounts
  const { accountIds } = placements
  return accounts.filter(
    (account) =>
      !INVESTMENTS.includes(account.type) ||
      (accountIds !== null && !accountIds.includes(account.id)),
  )
}

/** « Soldes »' sections, in their order, an empty one left out. */
export function balanceSections<T extends { type: AccountKind }>(
  accounts: T[],
) {
  return BALANCE_SECTIONS.map((section) => ({
    ...section,
    accounts: accounts.filter((account) =>
      section.types.includes(account.type),
    ),
  })).filter((section) => section.accounts.length > 0)
}

/** By balance, largest or smallest first; an unknown balance last. */
export function sortByBalance<T extends { balanceCents: number | null }>(
  accounts: T[],
  direction: 'desc' | 'asc',
): T[] {
  const sign = direction === 'desc' ? -1 : 1
  return [...accounts].sort((a, b) => {
    if (a.balanceCents === null) return b.balanceCents === null ? 0 : 1
    if (b.balanceCents === null) return -1
    return sign * (a.balanceCents - b.balanceCents)
  })
}

/** What is left on a gift card as a share of what was put on it, 0 to 100. */
export function leftShare(account: {
  balanceCents: number | null
  creditCents?: number | null
}): number {
  const credit = account.creditCents ?? 0
  if (credit <= 0) return 0
  return Math.min(
    100,
    Math.max(0, ((account.balanceCents ?? 0) / credit) * 100),
  )
}

/* ---------------------------------------------------------------------------
 * Patrimoine
 * ------------------------------------------------------------------------- */

/** The periods the curve can cover, in years. */
export const WORTH_PERIODS = [1, 3, 10] as const
export type WorthPeriod = (typeof WORTH_PERIODS)[number]
/** Month ends read at once, so switching period is instant: ten years and today's. */
export const WORTH_MONTHS = 10 * 12 + 1

/** One point of the curve: a month end's value, or today's (`month` null). */
export interface WorthPoint {
  cents: number
  month: string | null
}

/** « Fin oct. 2026 » for a month end, « Aujourd’hui » for today. */
export function worthPointLabel(point: WorthPoint): string {
  return point.month === null
    ? 'Aujourd’hui'
    : `Fin ${formatShortMonth(point.month)}`
}

/**
 * Each past month end's value (of the chosen accounts when `ids` is set),
 * the months before any balance left out; today's figure closes the curve.
 */
export function monthEnds(
  months: readonly {
    month: string
    netWorthCents: number | null
    accounts: readonly { accountId: string; balanceCents: number }[]
  }[],
  ids: ReadonlySet<string> | null,
): WorthPoint[] {
  return months.slice(0, -1).flatMap((month) => {
    const mine =
      ids === null
        ? null
        : month.accounts.filter((account) => ids.has(account.accountId))
    const cents =
      mine === null
        ? month.netWorthCents
        : mine.length > 0
          ? mine.reduce((sum, account) => sum + account.balanceCents, 0)
          : null
    return cents === null ? [] : [{ cents, month: month.month }]
  })
}

/**
 * The curve over the period picked: a longer period is offered only once the
 * data goes past the shorter one, and one not offered falls back to the
 * longest that is.
 */
export function worthCurve(
  ends: WorthPoint[],
  totalCents: number,
  picked: WorthPeriod,
): { periods: WorthPeriod[]; period: WorthPeriod; points: WorthPoint[] } {
  const periods = WORTH_PERIODS.filter(
    (_, i) => i === 0 || ends.length > WORTH_PERIODS[i - 1] * 12 + 1,
  )
  const period = periods.includes(picked) ? picked : periods[periods.length - 1]
  return {
    periods,
    period,
    points: [...ends.slice(-period * 12), { cents: totalCents, month: null }],
  }
}

/* ---------------------------------------------------------------------------
 * Argent dû
 * ------------------------------------------------------------------------- */

export interface OwedPerson {
  contactId: string
  name: string
  toMe: number
  iOwe: number
}

interface OwedRow {
  contactId: string
  name: string
  owedCents: number
}

/** People shown under the totals. */
const OWED_ROWS = 3

/**
 * One row per person, both sides on it when both are open (two amounts,
 * netted in the refund, #1230), the most open first.
 */
export function owedPeople(
  toMe: readonly OwedRow[],
  iOwe: readonly OwedRow[],
): OwedPerson[] {
  const byContact = new Map<string, OwedPerson>()
  const add = (row: OwedRow, column: 'toMe' | 'iOwe') => {
    const person = byContact.get(row.contactId) ?? {
      contactId: row.contactId,
      name: row.name,
      toMe: 0,
      iOwe: 0,
    }
    person[column] = row.owedCents
    byContact.set(row.contactId, person)
  }
  toMe.forEach((row) => add(row, 'toMe'))
  iOwe.forEach((row) => add(row, 'iOwe'))
  return [...byContact.values()]
    .sort((a, b) => Math.max(b.toMe, b.iOwe) - Math.max(a.toMe, a.iOwe))
    .slice(0, OWED_ROWS)
}

/* ---------------------------------------------------------------------------
 * Prélèvements
 * ------------------------------------------------------------------------- */

interface Recurring {
  status: string
  direction: string
  ended: boolean
  nextExpectedDate: string | null
  accountId: string
}

/**
 * The confirmed debits expected from today to `days` later (subscriptions,
 * fixed costs, prepaid renewals), on the chosen accounts, soonest first.
 */
export function upcomingDebits<T extends Recurring>(
  items: readonly T[],
  {
    today,
    days,
    accountIds,
  }: {
    today: string
    days: number
    accountIds: string[] | null
  },
): (T & { nextExpectedDate: string })[] {
  const until = addDays(today, days)
  const due = (item: T): item is T & { nextExpectedDate: string } =>
    item.status === 'confirmed' &&
    item.direction === 'debit' &&
    !item.ended &&
    item.nextExpectedDate !== null &&
    item.nextExpectedDate >= today &&
    item.nextExpectedDate <= until &&
    (accountIds === null || accountIds.includes(item.accountId))
  return items
    .filter(due)
    .sort((a, b) => a.nextExpectedDate.localeCompare(b.nextExpectedDate))
}

const weekdayDay = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

/**
 * When a debit falls, in a few letters: « Aujourd’hui », « Demain », else
 * the short weekday and the day (« Sam. 28 », « Mar. 1er »).
 */
export function debitDay(date: string, today: string): string {
  if (date === today) return 'Aujourd’hui'
  if (date === addDays(today, 1)) return 'Demain'
  const label = weekdayDay
    .format(new Date(`${date}T00:00:00Z`))
    .replace(/ 1$/, ' 1er')
  return label.charAt(0).toUpperCase() + label.slice(1)
}
