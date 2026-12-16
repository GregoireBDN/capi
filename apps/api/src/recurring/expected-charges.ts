import type { RecurringCadence } from '#/database/schema/domain-enums'
import { nextExpectedDate } from './detect.rules'
import { addDays, dayOfMonth, isLastDayOfMonth } from '#/common/calendar'

/**
 * Expected charges (#661, « Prévu »): a confirmed subscription's charge is
 * created by Capi as a manual expense on its day, before the statement
 * brings the bank row that replaces it (`imports/reconcile/`); a confirmed
 * monthly income (salary, housing benefit) the same way, as a manual
 * income (#967). Pure functions only: no I/O, no logging (names and
 * amounts are private).
 */

/** Cadences whose charges are created ahead (prepaid ones keep their reminder). */
export const EXPECTED_CADENCES: ReadonlySet<RecurringCadence> = new Set([
  'weekly',
  'monthly',
])

/**
 * Days back an occurrence is still created when its day passed without a
 * run (the server down, a subscription just confirmed or switched on).
 * Older ones are left to the statement.
 */
export const EXPECTED_CATCH_UP_DAYS = 7

/** What the job reads of a recurring item. */
export interface ExpectedSeriesItem {
  status: 'suggested' | 'confirmed' | 'dismissed'
  direction: 'debit' | 'credit'
  createsExpected: boolean
  termMonths: number | null
  cadence: RecurringCadence
  active: boolean
  /** Next occurrence after the latest one booked (bank or expected row). */
  nextExpectedDate: string | null
  endedOn: string | null
  /** Latest occurrence the job dealt with, so a deleted one never comes back. */
  expectedThrough: string | null
}

/** Whether Capi creates the charges of `item` ahead (the switch on, and a fit). */
export function createsExpectedCharges(
  item: Omit<ExpectedSeriesItem, 'nextExpectedDate' | 'expectedThrough'>,
): boolean {
  return (
    item.createsExpected &&
    item.status === 'confirmed' &&
    // A credit too (#967): its term is always null (prepaid is debit only).
    item.termMonths === null &&
    EXPECTED_CADENCES.has(item.cadence)
  )
}

/**
 * The occurrences of `item` to create as of `today` (Europe/Paris), oldest
 * first: from its next expected date, every one due by today (never a
 * future one), before its end date, after the latest the job dealt with,
 * and at most `EXPECTED_CATCH_UP_DAYS` old. None for an item the job does
 * not create charges for, or an inactive one.
 */
export function dueExpectedCharges(
  item: ExpectedSeriesItem,
  today: string,
): string[] {
  if (!createsExpectedCharges(item) || !item.active) return []
  if (item.nextExpectedDate === null) return []
  const floor = addDays(today, -EXPECTED_CATCH_UP_DAYS)
  // Month-end series stay at month end (Jan 31 → Feb 28 → Mar 31).
  const anchor = isLastDayOfMonth(item.nextExpectedDate)
    ? 31
    : dayOfMonth(item.nextExpectedDate)
  const due: string[] = []
  for (
    let on = item.nextExpectedDate;
    on <= today && (item.endedOn === null || on < item.endedOn);
    on = nextExpectedDate(on, item.cadence, anchor)
  ) {
    if (on < floor) continue
    if (item.expectedThrough !== null && on <= item.expectedThrough) continue
    due.push(on)
  }
  return due
}
