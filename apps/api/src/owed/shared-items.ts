import { eq, sql } from 'drizzle-orm'
import { categoriesTable, recurringItemsTable } from '#/database/schema'
import type { RecurringCadence } from '#/database/schema/domain-enums'
import { monthlyEquivalentCents } from '#/recurring/detect'
import { prepaidMonthlyCents } from '#/recurring/prepaid'
import { byName } from '#/recurring/recurring-text'
import type { ContactSharedItemDto } from './dto/shared-item.dto'
import type { Executor } from './owed-store'
import { recurringShareOf } from './shares'

/**
 * The recurring items shared with a contact, for the « Chaque mois » card of
 * their page (#987): each with its direction, category colour and their
 * part per month, sorted by name.
 */
export async function sharedItemsOf(
  executor: Executor,
  contact: { id: string; name: string },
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
  // Names are under the user's key (#839): sorted here, not in SQL.
  shared.sort(byName)
  return shared.map((item) => ({
    recurringItemId: item.id,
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
