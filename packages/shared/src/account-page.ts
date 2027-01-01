/**
 * What a cash account's page says, for the web and the phone: its balance's
 * month ends as a curve, the day it is up to, its statements and its
 * recurring debits in a few words. Amounts are integer cents, days
 * `YYYY-MM-DD` strings.
 */

import { formatShortMonth, monthWord } from './calendar'
import { daysBetween, isOutOfDate } from './days'
import { formatCents } from './money'
import { formatShortDay } from './period'
import { plural } from './plural'

/** What the rules read of an account's daily balance. */
export interface BalanceHistory {
  to: string | null
  points: readonly { date: string; balanceCents: number }[]
  gaps: readonly unknown[]
  dataUntil: string | null
  lastImportOn: string | null
}

export interface CurvePoint {
  cents: number
  /** « Fin oct. 2026 », « Au 8 déc. ». */
  label: string
  /** Its month (`2026-10`), for the scale of a chart. */
  month: string
}

/**
 * The balance at each month end of the history, then its last known day
 * (the owner, 2026-12-18: « reprendre la même chose qu'au tableau de
 * bord »). Empty under three points: no curve to draw.
 */
export function monthEndPoints(
  history: BalanceHistory | undefined,
  year: string,
): CurvePoint[] {
  const ends = new Map<string, { date: string; cents: number }>()
  for (const point of history?.points ?? []) {
    ends.set(point.date.slice(0, 7), {
      date: point.date,
      cents: point.balanceCents,
    })
  }
  const all = [...ends.entries()]
  const points = all.map(([month, end], i) => ({
    cents: end.cents,
    month,
    label:
      i === all.length - 1
        ? `Au ${formatShortDay(end.date, year)}`
        : `Fin ${formatShortMonth(month)}`,
  }))
  return points.length > 2 ? points : []
}

/** « Au 8 déc. »: the bank data's last day, or the statement period end. */
export function upToLabel(
  account: { balanceDate: string | null },
  history: BalanceHistory | undefined,
  year: string,
): string | null {
  const upTo =
    [account.balanceDate, history?.dataUntil ?? null]
      .filter((day): day is string => day !== null)
      .sort()
      .at(-1) ?? null
  return upTo === null ? null : `Au ${formatShortDay(upTo, year)}`
}

/**
 * The curve's points: the last one is the day the bank data goes to, not a
 * later row.
 */
export function balancePoints(
  account: { balanceDate: string | null },
  history: BalanceHistory | undefined,
  year: string,
): CurvePoint[] {
  const upTo = upToLabel(account, history, year)
  return monthEndPoints(history, year).map((point, i, all) =>
    i === all.length - 1 && upTo !== null ? { ...point, label: upTo } : point,
  )
}

/** `il y a 92 jours`, `hier`, `aujourd’hui`. */
export function formatAge(days: number): string {
  if (days <= 0) return 'aujourd’hui'
  if (days === 1) return 'hier'
  return `il y a ${days} jours`
}

/** The key of the gap at the curve's end: adds the statement missing. */
export const ADD_STATEMENT = 'Ajouter le\u00a0relevé'

/**
 * Why an account's curve stops short (#1902): its bank data ends before the
 * previous month's end. Said with the gap's key, which is a drawing; null
 * while the account is up to date.
 */
export function missingStatement(
  history: BalanceHistory | undefined,
  today: string,
): string | null {
  const dataUntil = history?.dataUntil ?? null
  if (!isOutOfDate(dataUntil, today)) return null
  return dataUntil === null
    ? 'aucun relevé importé'
    : `les opérations s’arrêtent au ${formatShortDay(dataUntil, today.slice(0, 4))}`
}

/** « Décembre au calme »: a month without any operation (#1903). */
export function quietMonth(month: string): string {
  const word = monthWord(month)
  return `${word.charAt(0).toUpperCase()}${word.slice(1)} au calme`
}

/** What the « Relevés » row says, most pressing first. */
export function importsSummary(
  history: BalanceHistory | undefined,
  today: string,
  mine: readonly { status: string }[],
): string {
  const pending = mine.filter((item) => item.status === 'pending').length
  if (pending > 0)
    return plural(pending, 'import à valider', 'imports à valider')
  const gaps = history?.gaps.length ?? 0
  if (gaps > 0) return plural(gaps, 'écart de solde', 'écarts de solde')
  if (mine.length === 0) return 'aucun'
  return history?.to
    ? `à jour au ${formatShortDay(history.to, today.slice(0, 4))}`
    : plural(mine.length, 'import')
}

/** The « Relevés » row is said in amber: an import waits or a gap shows. */
export const importsNeedCare = (
  history: BalanceHistory | undefined,
  mine: readonly { status: string }[],
): boolean =>
  mine.some((item) => item.status === 'pending') ||
  (history?.gaps.length ?? 0) > 0

/** What the rules read of a recurring item. */
interface RecurringDebit {
  accountId: string | null
  status: string
  direction: string
  ended: boolean
  active: boolean
  ownYearlyCostCents: number
}

/**
 * The confirmed recurring debits paid from the account, not cancelled, as
 * the « Abonnements » row says them: « 3 · 42,00 € / mois », the owner's
 * part (#359); null without any.
 */
export function recurringDebitsSummary(
  items: readonly RecurringDebit[],
  accountId: string,
): string | null {
  const mine = items.filter(
    (item) =>
      item.accountId === accountId &&
      item.status === 'confirmed' &&
      item.direction === 'debit' &&
      !item.ended,
  )
  if (mine.length === 0) return null
  const yearly = mine
    .filter((item) => item.active)
    .reduce((sum, item) => sum + item.ownYearlyCostCents, 0)
  return `${mine.length} · ${formatCents(Math.round(yearly / 12))} / mois`
}

/** From this many days before a gift card's last day, the date turns amber. */
const GIFT_CARD_SOON_DAYS = 30

/** A gift card in its last month (#941). */
export const giftCardEndsSoon = (expiresOn: string, today: string): boolean =>
  daysBetween(today, expiresOn) <= GIFT_CARD_SOON_DAYS

/**
 * What a « Solde seul » account's balance moved by since the typed balance
 * before (#775), and that balance's day; null with fewer than two.
 */
export function changeSincePrevious(
  snapshots: readonly { date: string; valueCents: number }[],
): { cents: number; since: string } | null {
  const latest = snapshots.at(-1)
  const previous = snapshots.at(-2)
  if (!latest || !previous) return null
  return {
    cents: latest.valueCents - previous.valueCents,
    since: previous.date,
  }
}
