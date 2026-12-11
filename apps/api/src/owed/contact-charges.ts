import { eq, type SQL, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { addMonths, daysInMonth, maxDate } from '#/common/calendar'
import { currentTextKeys } from '#/common/encryption/user-text'
import {
  contactChargesTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import type { Executor } from './owed-store'

/**
 * Monthly charges a contact pays (#1027): the occurrences due, and the
 * debts Capi writes for them. Never logs a name or an amount.
 */

/** What the occurrence rule reads of a charge. */
export interface ChargeSchedule {
  dayOfMonth: number
  startsOn: string
  endedOn: string | null
  chargedThrough: string | null
}

/** The charge's day in the month of `date` (31: the month's last day). */
export function chargeDayIn(date: string, dayOfMonth: number): string {
  const [year, month] = date.split('-').map(Number)
  const day = Math.min(dayOfMonth, daysInMonth(year, month))
  return `${date.slice(0, 7)}-${String(day).padStart(2, '0')}`
}

/** The first occurrence on or after `from`. */
export function nextChargeDay(from: string, dayOfMonth: number): string {
  const inMonth = chargeDayIn(from, dayOfMonth)
  return inMonth >= from
    ? inMonth
    : chargeDayIn(addMonths(`${from.slice(0, 7)}-01`, 1), dayOfMonth)
}

/**
 * The occurrences to write as of `today` (Europe/Paris), oldest first: each
 * month's day from the start on, up to today (never a future one), before
 * the end, after the latest already dealt with. Pure.
 */
export function dueChargeDays(charge: ChargeSchedule, today: string): string[] {
  const due: string[] = []
  for (
    let on = nextChargeDay(charge.startsOn, charge.dayOfMonth);
    on <= today && (charge.endedOn === null || on < charge.endedOn);
    on = chargeDayIn(addMonths(`${on.slice(0, 7)}-01`, 1), charge.dayOfMonth)
  ) {
    if (charge.chargedThrough !== null && on <= charge.chargedThrough) continue
    due.push(on)
  }
  return due
}

/** A debt's dedupe hash: a manual row's, as « Quelqu’un a payé pour moi » writes. */
export const debtDedupeHash = (): string => `manual:${randomUUID()}`

/** The label and merchant a debt takes. */
type DebtText = { rawLabel: string | SQL; merchant: string | SQL }

/**
 * Writes the debts due as of `today` of the user's charges (one, or all),
 * in `tx`: for each occurrence, the manual expense without an account
 * holding the owner's part, paid by the contact, in the charge's category,
 * linked to its charge and day, and its `i_owe` receivable with the bill
 * beside, as « Quelqu’un a payé pour moi » writes them. The charge
 * remembers the latest occurrence (`charged_through`), so a debt deleted by
 * hand never comes back; the unique occurrence key makes concurrent runs
 * harmless. Returns how many debts were written; the contacts they concern
 * in `contacts`.
 */
export async function writeDueContactCharges(
  tx: Executor,
  {
    today,
    dedupeHash,
    chargeId,
  }: { today: string; dedupeHash: () => string; chargeId?: string },
): Promise<{ written: number; contacts: string[] }> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('contact_charges_debts'))`,
  )
  const c = contactChargesTable
  // A job reads no name of a moved user (#839): it writes from the copies
  // (the name reads « Verrouillé » then).
  const keys = currentTextKeys()
  const job = !!keys?.job && keys.encrypted
  const charges = await tx
    .select({
      id: c.id,
      contactId: c.contactId,
      categoryId: c.categoryId,
      billCents: c.billCents,
      partCents: c.partCents,
      dayOfMonth: c.dayOfMonth,
      startsOn: c.startsOn,
      endedOn: c.endedOn,
      chargedThrough: c.chargedThrough,
      rawLabelCopy: c.expectedRawLabel,
      merchantCopy: c.expectedMerchant,
      name: c.name,
    })
    .from(c)
    .where(chargeId === undefined ? undefined : eq(c.id, chargeId))
  let written = 0
  const contacts = new Set<string>()
  for (const charge of charges) {
    const due = dueChargeDays(charge, today)
    if (due.length === 0) continue
    let text: DebtText | null = null
    if (charge.rawLabelCopy && charge.merchantCopy) {
      text = {
        rawLabel: sql`${charge.rawLabelCopy}::text`,
        merchant: sql`${charge.merchantCopy}::text`,
      }
    } else if (!job) {
      text = { rawLabel: charge.name, merchant: charge.name }
    }
    // Without its name under the key the job cannot write it: left for a
    // request (or the next run once a request made the copies).
    if (text === null) continue
    const rows = await tx
      .insert(transactionsTable)
      .values(
        due.map((on) => ({
          accountId: null,
          paidByContactId: charge.contactId,
          bookingDate: on,
          amountCents: -charge.partCents,
          ...text,
          kind: 'expense' as const,
          categoryId: charge.categoryId,
          needsReview: charge.categoryId === null,
          manual: true,
          dedupeHash: dedupeHash(),
          contactChargeId: charge.id,
          contactChargeOn: on,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: transactionsTable.id })
    if (rows.length > 0) {
      await tx.insert(receivablesTable).values(
        rows.map((row) => ({
          direction: 'i_owe' as const,
          transactionId: row.id,
          contactId: charge.contactId,
          amountCents: charge.partCents,
          billCents: charge.billCents,
        })),
      )
      contacts.add(charge.contactId)
    }
    await tx
      .update(c)
      .set({
        chargedThrough: due.reduce(
          (latest, on) => maxDate(latest, on),
          charge.chargedThrough ?? due[0],
        ),
      })
      .where(eq(c.id, charge.id))
    written += rows.length
  }
  return { written, contacts: [...contacts] }
}
