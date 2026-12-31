import { asc, eq, inArray, sql } from 'drizzle-orm'
import { isJobWithoutText } from '#/common/encryption/user-text'
import {
  categorySharesTable,
  contactsTable,
  type SelectRecurringItem,
} from '#/database/schema'
import type { RecurringCategoryPartDto } from './dto/recurring-share.dto'
import type { Executor } from './series-transactions'

type Item = Pick<
  SelectRecurringItem,
  'categoryId' | 'direction' | 'status' | 'shareContactId' | 'justForMe'
>

/** Whether the charges of `item` follow the sharing of its category. */
const followsCategory = (item: Item): boolean =>
  item.categoryId !== null &&
  item.direction === 'debit' &&
  item.status === 'confirmed' &&
  item.shareContactId === null &&
  !item.justForMe

/**
 * Who the category of each item is shared with (#1879), for the items whose
 * charges follow it: the parts `applyCategoryShares` gives them. A job does
 * not read the names.
 */
export async function categoryParts(
  executor: Executor,
  items: readonly Item[],
): Promise<(item: Item) => RecurringCategoryPartDto[]> {
  const ids = items.filter(followsCategory).map((item) => item.categoryId!)
  const byCategory = new Map<string, RecurringCategoryPartDto[]>()
  if (ids.length > 0) {
    const s = categorySharesTable
    const rows = await executor
      .select({
        categoryId: s.categoryId,
        contactId: s.contactId,
        contactName: isJobWithoutText()
          ? sql<string>`''`.as('contact_name')
          : contactsTable.name,
        bps: sql<number>`coalesce(${s.bps}, ${contactsTable.usualShareBps})`.mapWith(
          Number,
        ),
        from: s.startsOn,
      })
      .from(s)
      .innerJoin(contactsTable, eq(contactsTable.id, s.contactId))
      .where(inArray(s.categoryId, [...new Set(ids)]))
      .orderBy(asc(s.createdAt), asc(s.id))
    for (const { categoryId, ...part } of rows) {
      byCategory.set(categoryId, [...(byCategory.get(categoryId) ?? []), part])
    }
  }
  return (item) =>
    followsCategory(item) ? (byCategory.get(item.categoryId!) ?? []) : []
}
