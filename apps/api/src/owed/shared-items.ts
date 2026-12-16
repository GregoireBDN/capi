import { and, eq, gt, isNull, or, sql } from 'drizzle-orm'
import {
  categoriesTable,
  contactChargesTable,
  recurringItemsTable,
} from '#/database/schema'
import type { RecurringCadence } from '#/database/schema/domain-enums'
import { monthlyEquivalentCents } from '#/recurring/detect.rules'
import { prepaidMonthlyCents } from '#/recurring/prepaid'
import type { ContactSharedItemDto } from './dto/shared-item.dto'
import type { Executor } from './owed-store'
import { recurringShareOf } from '#/common/shares'

/**
 * The recurring items shared with a contact, and the charges she pays every
 * month (#1027), for the « Chaque mois » card of their page (#987): each
 * with its direction, category colour and their part per month, sorted by
 * name.
 */
export async function sharedItemsOf(
  executor: Executor,
  contact: { id: string; name: string },
  today: string,
): Promise<ContactSharedItemDto[]> {
  const r = recurringItemsTable
  const shared = await executor
    .select({
      id: r.id,
      name: r.name,
      bps: r.shareBps,
      amountCents: r.shareAmountCents,
      from: r.shareFrom,
      direction: r.direction,
      chargeCents:
        sql<number>`coalesce(${r.amountCents}, ${r.typicalAmountCents})`.mapWith(
          Number,
        ),
      cadence: r.cadence,
      cadenceOverride: r.cadenceOverride,
      termMonths: r.termMonths,
      categoryColor: categoriesTable.color,
    })
    .from(r)
    .leftJoin(categoriesTable, eq(categoriesTable.id, r.categoryId))
    .where(eq(r.shareContactId, contact.id))
  const items: ContactSharedItemDto[] = shared.map((item) => ({
    recurringItemId: item.id,
    contactChargeId: null,
    startsOn: null,
    dayOfMonth: null,
    name: item.name,
    direction: item.direction,
    categoryColor: item.categoryColor,
    monthlyCents: sharedMonthlyCents(item),
    share: {
      contactId: contact.id,
      contactName: contact.name,
      bps: item.bps,
      amountCents: item.amountCents,
      from: item.from!,
    },
  }))
  items.push(...(await chargesPaidBy(executor, contact.id, today)))
  return items.sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'fr') ||
      (a.recurringItemId ?? a.contactChargeId ?? '').localeCompare(
        b.recurringItemId ?? b.contactChargeId ?? '',
      ),
  )
}

/**
 * The charges she pays every month that still run (#1027): what the owner
 * owes her on each, the `credit` side of the card.
 */
async function chargesPaidBy(
  executor: Executor,
  contactId: string,
  today: string,
): Promise<ContactSharedItemDto[]> {
  const c = contactChargesTable
  const rows = await executor
    .select({
      id: c.id,
      name: c.name,
      partCents: c.partCents,
      dayOfMonth: c.dayOfMonth,
      startsOn: c.startsOn,
      categoryColor: categoriesTable.color,
    })
    .from(c)
    .leftJoin(categoriesTable, eq(categoriesTable.id, c.categoryId))
    .where(
      and(
        eq(c.contactId, contactId),
        or(isNull(c.endedOn), gt(c.endedOn, today)),
      ),
    )
  return rows.map((row) => ({
    recurringItemId: null,
    contactChargeId: row.id,
    dayOfMonth: row.dayOfMonth,
    startsOn: row.startsOn > today ? row.startsOn : null,
    name: row.name,
    direction: 'credit' as const,
    categoryColor: row.categoryColor,
    monthlyCents: row.partCents,
    share: null,
  }))
}

/**
 * The contact's part of a shared recurring item, as a monthly figure: its
 * share of one charge (the owner's amount, else the typical one), spread
 * over the item's cadence or prepaid term.
 */
function sharedMonthlyCents(item: {
  bps: number | null
  amountCents: number | null
  chargeCents: number
  cadence: RecurringCadence
  cadenceOverride: RecurringCadence | null
  termMonths: number | null
}): number {
  const part = recurringShareOf(item.chargeCents, item)
  return item.termMonths !== null
    ? prepaidMonthlyCents(part, item.termMonths)
    : monthlyEquivalentCents(part, item.cadenceOverride ?? item.cadence)
}
