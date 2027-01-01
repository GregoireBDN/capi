import { everyWords } from './subscription-follow'
import { addDays, daysBetween } from './days'
import { formatCents } from './money'
import { CADENCE_UNITS, formatDayMonth, formatRelativeDay } from './recurring'
import type { RecurringGroups, RecurringItem } from './recurring'
import { ownPart } from './year-ahead'

/**
 * What the Abonnements page shows of its items (#545, #1218), for the web
 * and the phone app: the total and its parts, a row's amount and its one
 * line, a cancellation's dates.
 */

export interface RecurringPart {
  key: 'subscriptions' | 'fixed' | 'variable'
  count: number
  yearlyCents: number
  /** Yearly / 12, rounded: what the section header shows. */
  monthlyCents: number
}

/** Items still counted: active and not cancelled as of today. */
export function countedItems<T extends Pick<RecurringItem, 'active' | 'ended'>>(
  items: readonly T[],
): T[] {
  return items.filter((item) => item.active && !item.ended)
}

/**
 * The page's own split of the recurring debits: subscriptions, other fixed
 * costs, variable costs. The parts do not overlap (a subscription is never
 * counted again as a fixed cost) and each one's monthly amount is its
 * section header's, so they add up to the total shown above them. Empty
 * parts are left out.
 */
export function recurringParts(groups: RecurringGroups): RecurringPart[] {
  return (['subscriptions', 'fixed', 'variable'] as const)
    .map((key) => {
      const items = countedItems(groups[key])
      // The owner's part of an item shared with a contact (#359).
      const yearlyCents = items.reduce(
        (sum, item) => sum + item.ownYearlyCostCents,
        0,
      )
      return {
        key,
        count: items.length,
        yearlyCents,
        monthlyCents: Math.round(yearlyCents / 12),
      }
    })
    .filter((part) => part.count > 0)
}

/** What a row's bar measures: the owner's part of a month (#359). */
export function monthlyShare(item: Pick<RecurringItem, 'ownYearlyCostCents'>) {
  return Math.round(item.ownYearlyCostCents / 12)
}

/** A section's items in the order shown: the biggest monthly cost first. */
export function byMonthlyShare<T extends RecurringItem>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      monthlyShare(b) - monthlyShare(a) || a.name.localeCompare(b.name, 'fr'),
  )
}

/** What a section costs a month: its counted items' part of a year / 12. */
export function sectionMonthlyCents(items: readonly RecurringItem[]): number {
  return Math.round(
    countedItems(items).reduce(
      (sum, item) => sum + item.ownYearlyCostCents,
      0,
    ) / 12,
  )
}

const NO_CATEGORY = 'none'

/** An item with its category's name, as the API sends it. */
type Filed = RecurringItem & { categoryName: string | null }

/** The items of a list filed under one category. */
export interface CategoryGroup<T> {
  /** The category's id, « none » without one. */
  key: string
  title: string
  items: T[]
  /** What they cost a month together; null when the one row says it. */
  monthlyCents: number | null
}

/**
 * A list of debits by category (#1878, the owner: « ranger les abonnements
 * et les charges par catégorie »): the dearest category first, what has none
 * last, the biggest item first in each.
 */
export function byCategory<T extends Filed>(
  items: readonly T[],
): CategoryGroup<T>[] {
  const filed = new Map<string, T[]>()
  for (const item of byMonthlyShare(items)) {
    const key = item.categoryId ?? NO_CATEGORY
    filed.set(key, [...(filed.get(key) ?? []), item])
  }
  return [...filed]
    .map(([key, own]) => ({ key, own, cents: sectionMonthlyCents(own) }))
    .sort(
      (a, b) =>
        Number(a.key === NO_CATEGORY) - Number(b.key === NO_CATEGORY) ||
        b.cents - a.cents,
    )
    .map(({ key, own, cents }) => ({
      key,
      title: own[0].categoryName ?? 'Sans catégorie',
      items: own,
      monthlyCents: own.length > 1 ? cents : null,
    }))
}

/**
 * The accounts paying the debits shown (#1972), by id, when there are
 * several: each row then wears its account's bank. Empty while one account
 * pays everything, the badge saying nothing then.
 */
export function payingAccounts<T extends { id: string }>(
  debits: readonly { accountId: string }[],
  accounts: readonly T[],
): ReadonlyMap<string, T> {
  const paying = new Set(debits.map(({ accountId }) => accountId))
  if (paying.size < 2) return new Map()
  return new Map(
    accounts.filter(({ id }) => paying.has(id)).map((one) => [one.id, one]),
  )
}

/** Prepaid plans whose renewal asks to keep or cancel them. */
export function dueRenewals<
  T extends Pick<RecurringItem, 'renewalReminder' | 'renewalDate'>,
>(items: readonly T[]): T[] {
  return items.filter((item) => item.renewalReminder && item.renewalDate)
}

/** A next charge this close is « soon ». */
const SOON_DAYS = 10

export interface NextDate {
  /**
   * `inactive`: last seen; `end`: its end comes first; `renewal`: a prepaid
   * plan's; `soon`: a charge under ten days away; `plain`: any other.
   */
  kind: 'inactive' | 'end' | 'renewal' | 'soon' | 'plain'
  text: string
}

/**
 * A row's one line under its bar (#545: the details are in the editor): when
 * the next charge comes, a prepaid plan's renewal date, an end that comes
 * first, or when an inactive series was last seen.
 */
export function nextDate(
  item: Pick<
    RecurringItem,
    'active' | 'lastSeenDate' | 'nextExpectedDate' | 'endedOn' | 'termMonths'
  >,
  today: string,
): NextDate | null {
  if (!item.active)
    return {
      kind: 'inactive',
      text: `Inactif · ${formatRelativeDay(item.lastSeenDate, today)}`,
    }
  const next = item.nextExpectedDate
  const { endedOn } = item
  if (endedOn !== null && (next === null || next >= endedOn))
    return { kind: 'end', text: `fin le ${formatDayMonth(endedOn, today)}` }
  if (!next) return null
  if (item.termMonths)
    return {
      kind: 'renewal',
      text:
        Math.abs(daysBetween(today, next)) <= 30
          ? formatRelativeDay(next, today)
          : formatDayMonth(next, today),
    }
  const days = daysBetween(today, next)
  return {
    kind: days >= 0 && days < SOON_DAYS ? 'soon' : 'plain',
    text: formatRelativeDay(next, today),
  }
}

/**
 * A row's amount: a month's when the item is monthly or prepaid (its
 * monthly equivalent), otherwise its period's with the period after it
 * (« 48,00 € », « an »); « ~ » for a variable amount, « + » for an income.
 * A shared item's is the owner's part, so the rows add up to the total
 * (#1878).
 */
export function rowAmount(
  item: Pick<
    RecurringItem,
    | 'termMonths'
    | 'cadence'
    | 'monthlyEquivalentCents'
    | 'typicalAmountCents'
    | 'amountType'
    | 'direction'
    | 'yearlyCostCents'
    | 'ownYearlyCostCents'
  >,
  credit: boolean = item.direction === 'credit',
): { amount: string; unit: string | null } {
  const monthly = item.termMonths !== null || item.cadence === 'monthly'
  const cents = item.termMonths
    ? item.monthlyEquivalentCents
    : item.typicalAmountCents
  const approx = item.amountType === 'variable' && !item.termMonths ? '~ ' : ''
  return {
    amount: `${approx}${credit ? '+' : ''}${formatCents(ownPart(item, cents))}`,
    unit: monthly ? null : CADENCE_UNITS[item.cadence],
  }
}

/** « Prochain le 12 janv. », « Renouvelé le … » or « Dernier le … ». */
export function dueText(
  item: Pick<
    RecurringItem,
    | 'termMonths'
    | 'renewalDate'
    | 'nextExpectedDate'
    | 'endedOn'
    | 'lastSeenDate'
  >,
  today: string,
): string {
  const next = item.termMonths ? item.renewalDate : item.nextExpectedDate
  if (next && (item.endedOn === null || next < item.endedOn)) {
    return `${item.termMonths ? 'Renouvelé' : 'Prochain'} le ${formatDayMonth(next, today)}`
  }
  return `Dernier le ${formatDayMonth(item.lastSeenDate, today)}`
}

/**
 * How far a prepaid term has run, from its last payment to its renewal
 * (0 to 1); null for an item without a term.
 */
export function prepaidProgress(
  item: Pick<RecurringItem, 'termMonths' | 'renewalDate' | 'lastSeenDate'>,
  today: string,
): number | null {
  if (!item.termMonths || !item.renewalDate) return null
  const term = daysBetween(item.lastSeenDate, item.renewalDate)
  if (term <= 0) return 1
  return Math.min(1, Math.max(0, daysBetween(item.lastSeenDate, today) / term))
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** A real `YYYY-MM-DD` day. */
export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  return utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
}

/**
 * The end date that lets the next expected charge through: the day after
 * it (`endedOn` is the first day without a charge). A prepaid plan's next
 * date is its renewal: the term paid runs until then, so cancelling « au
 * renouvellement » ends on that very day (the renewal is not expected).
 * Null when no charge is expected from today on.
 */
export function afterNextCharge(
  item: Pick<RecurringItem, 'nextExpectedDate'> &
    Partial<Pick<RecurringItem, 'termMonths'>>,
  today: string,
): string | null {
  if (!item.nextExpectedDate || item.nextExpectedDate < today) return null
  return item.termMonths
    ? item.nextExpectedDate
    : addDays(item.nextExpectedDate, 1)
}

/** How the end of a cancellation was chosen. */
export type EndWhen = 'today' | 'next' | 'other'

/** Which of the quick choices `endedOn` is, else another day. */
export function endWhen(
  item: Pick<RecurringItem, 'nextExpectedDate'> &
    Partial<Pick<RecurringItem, 'termMonths'>>,
  endedOn: string,
  today: string,
): EndWhen {
  if (endedOn === today) return 'today'
  return endedOn === afterNextCharge(item, today) ? 'next' : 'other'
}

/** « Après l’échéance » (short: whole at 320px), or a renewal. */
export function afterNextLabel(
  item: Partial<Pick<RecurringItem, 'termMonths'>>,
): string {
  return item.termMonths ? 'Au renouvellement' : 'Après l’échéance'
}

/**
 * What the row « Fin » says of the day chosen (#1268): « Aujourd’hui »,
 * « Après le 7 janv. » (the next charge still leaves), « Au renouvellement »
 * or the day itself.
 */
export function endSummary(
  item: Pick<RecurringItem, 'nextExpectedDate'> &
    Partial<Pick<RecurringItem, 'termMonths'>>,
  endedOn: string,
  today: string,
): string {
  const when = endWhen(item, endedOn, today)
  if (when === 'today') return 'Aujourd’hui'
  if (when === 'other' || !item.nextExpectedDate)
    return isCalendarDate(endedOn) ? formatDayMonth(endedOn, today) : 'Choisir'
  return item.termMonths
    ? 'Au renouvellement'
    : `Après le ${formatDayMonth(item.nextExpectedDate, today)}`
}

/** Under the rows of « Résilier »: until when it still counts. */
export function endHint(endedOn: string, today: string): string {
  return endedOn <= today
    ? 'Il sort des totaux dès maintenant.'
    : `Dernier jour compté : ${formatDayMonth(addDays(endedOn, -1), today)}`
}

/**
 * « Assurance confirmé », or « … confirmé, payé chaque année » for a
 * quarterly or yearly debit, which confirming makes prepaid (#439).
 */
export function confirmedMessage(item: {
  name: string
  termMonths: number | null
}): string {
  return item.termMonths
    ? `Confirmé, payé ${everyWords(item.termMonths)} · ${item.name}`
    : `Confirmé · ${item.name}`
}

/** What a save of the editor did, for its toast. */
export function savedMessage(
  saved: { name: string; termMonths: number | null },
  status?: RecurringItem['status'],
): string {
  if (status === 'confirmed') return confirmedMessage(saved)
  if (status === 'dismissed') return `Ignoré · ${saved.name}`
  if (status === 'suggested')
    return `Remis dans les suggestions · ${saved.name}`
  return `Enregistré · ${saved.name}`
}

/**
 * The charges an unfollowed expense brings to a followed item (#938): its
 * own, and those of its series at its price, since the label the bank cut
 * comes back alike.
 */
export function sameCharges(expense: {
  transactionId: string
  amountCents: number
  occurrences: readonly { transactionId: string; amountCents: number }[]
}): string[] {
  const same = expense.occurrences
    .filter((charge) => charge.amountCents === expense.amountCents)
    .map((charge) => charge.transactionId)
  return same.includes(expense.transactionId)
    ? same
    : [expense.transactionId, ...same]
}

/** What the panel of an unfollowed expense reads (#938, #1268). */
interface UnfollowedExpense {
  bookingDate: string
  occurrences: readonly { date: string }[]
  looksLike: { name: string; amountCents: number; day: number } | null
}

/** The days it was charged, oldest first, the latest four at most. */
export function seenDays(expense: UnfollowedExpense): string[] {
  const days = new Set([
    expense.bookingDate,
    ...expense.occurrences.map((one) => one.date),
  ])
  return [...days].sort().slice(-SEEN_DAYS)
}
const SEEN_DAYS = 4

/** For screen readers: what it is, and what it looks like. */
export function unfollowedExplain(expense: UnfollowedExpense): string {
  const like = expense.looksLike
  if (!like) return 'Un prélèvement classé Abonnements, pas encore suivi.'
  const day = like.day === 1 ? '1er' : like.day
  return `Il ressemble à ${like.name}, ${formatCents(like.amountCents)} le ${day} du mois.`
}
