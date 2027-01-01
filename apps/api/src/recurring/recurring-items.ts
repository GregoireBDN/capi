import { BadRequestException } from '@nestjs/common'
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  sql,
} from 'drizzle-orm'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  documentsTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { isJobWithoutText } from '#/common/encryption/user-text'
import { partsTotal, recurringShareOf } from '#/common/shares'
import {
  accountHorizons,
  groupTransactions,
  monthlyEquivalentCents,
  seriesKey,
  yearlyCostCents,
} from './detect.rules'
import { categoryParts } from './category-parts'
import type { RecurringItemDto } from './dto/recurring.dto'
import type { RecurringCategoryPartDto } from './dto/recurring-share.dto'
import {
  type BaseItemDto,
  itemDto,
  type ItemRow,
  type PrepaidPayment,
} from './item-dto'
import { prepaidMonthlyCents, prepaidYearlyCents } from './prepaid'
import { byName } from './recurring-text'
import { keptOccurrences } from './series-rows'
import { type Executor, seriesTransactions } from './series-transactions'

/**
 * Reading recurring items with their stats, recomputed from their series'
 * transactions on every read (so they follow imports and cadence
 * overrides). Never logs labels or amounts.
 */

const itemColumns = {
  item: recurringItemsTable,
  accountName: accountsTable.name,
  shareContactName: contactsTable.name,
  categorySlug: categoriesTable.slug,
  categoryName: categoriesTable.name,
  categoryColor: categoriesTable.color,
  categoryIcon: categoriesTable.icon,
  // Its cancellation proof in the vault (#948).
  cancellationProofId: sql<
    string | null
  >`(select ${documentsTable.id} from ${documentsTable} where ${documentsTable.recurringItemId} = ${recurringItemsTable.id})`,
}

/** The items matching `where`, by name, with their stats and share. */
export async function readItems(
  executor: Executor,
  where: SQL | undefined,
  today: string,
): Promise<RecurringItemDto[]> {
  const rows: ItemRow[] = await executor
    .select(itemColumns)
    .from(recurringItemsTable)
    .innerJoin(
      accountsTable,
      eq(accountsTable.id, recurringItemsTable.accountId),
    )
    .leftJoin(
      categoriesTable,
      eq(categoriesTable.id, recurringItemsTable.categoryId),
    )
    .leftJoin(
      contactsTable,
      eq(contactsTable.id, recurringItemsTable.shareContactId),
    )
    .where(where)
  if (rows.length === 0) return []
  // Names are under the user's key (#839): sorted here, not in SQL.
  rows.sort((a, b) => byName(a.item, b.item))

  const accountIds = [...new Set(rows.map((row) => row.item.accountId))]
  const transactions = await seriesTransactions(
    executor,
    inArray(transactionsTable.accountId, accountIds),
  )
  const groups = groupTransactions(transactions)
  const horizons = accountHorizons(transactions, today)
  const payments = await prepaidPayments(
    executor,
    rows
      .filter((row) => row.item.termMonths !== null)
      .map((row) => row.item.id),
  )
  const partsOf = await categoryParts(
    executor,
    rows.map((row) => row.item),
  )
  return rows.map((row) => {
    const { item } = row
    const dto = itemDto({
      row,
      payments: payments.get(item.id) ?? [],
      group: groups.get(
        seriesKey(item.accountId, item.merchantKey, item.direction),
      ),
      asOf: horizons.get(item.accountId) ?? today,
      today,
    })
    return withShare(row, dto, partsOf(row.item))
  })
}

/**
 * The items a list shows. A job reads no label of a moved user (#749): it
 * gets them as the last detection left them, without their names (#1373).
 */
export function listItems(
  executor: Executor,
  where: SQL | undefined,
  today: string,
): Promise<RecurringItemDto[]> {
  return isJobWithoutText()
    ? readStoredItems(executor, where, today)
    : readItems(executor, where, today)
}

/**
 * Items without reading a label, a note or a name under the user's key
 * (#749): for a job, which runs without the key. A series is made of the
 * rows last kept as its own (`series_rows`, #1376: the labels are not read
 * again), so it has the dates, amounts and price history its page shows;
 * one with no row kept yet stands as its last detection stored it. A
 * prepaid plan has its payments. Enough to create expected charges and to
 * tell an alert (#1373), not to show them.
 */
export async function readStoredItems(
  executor: Executor,
  where: SQL | undefined,
  today: string,
): Promise<RecurringItemDto[]> {
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const { notes, name, merchantKey, icon, ...columns } =
    getTableColumns(recurringItemsTable)
  /* eslint-enable @typescript-eslint/no-unused-vars */
  const stored = await executor
    .select({
      item: columns,
      accountName: accountsTable.name,
      categorySlug: categoriesTable.slug,
      categoryName: categoriesTable.name,
      categoryColor: categoriesTable.color,
      categoryIcon: categoriesTable.icon,
    })
    .from(recurringItemsTable)
    .innerJoin(
      accountsTable,
      eq(accountsTable.id, recurringItemsTable.accountId),
    )
    .leftJoin(
      categoriesTable,
      eq(categoriesTable.id, recurringItemsTable.categoryId),
    )
    .where(where)
  if (stored.length === 0) return []
  const horizons = await storedHorizons(
    executor,
    [...new Set(stored.map((row) => row.item.accountId))],
    today,
  )
  const payments = await prepaidPayments(
    executor,
    stored
      .filter((row) => row.item.termMonths !== null)
      .map((row) => row.item.id),
  )
  const kept = await keptOccurrences(
    executor,
    stored.map((row) => row.item),
  )
  const groupOf = (id: string) => {
    const occurrences = kept.get(id)
    return occurrences && { occurrences }
  }
  const partsOf = await categoryParts(
    executor,
    stored.map((row) => row.item),
  )
  return stored.map((storedRow) => {
    const row: ItemRow = {
      ...storedRow,
      // Under the user's key (#839): the expected charges take the copies
      // of the name instead.
      item: {
        ...storedRow.item,
        notes: null,
        name: '',
        merchantKey: '',
        icon: null,
      },
      shareContactName: null,
      cancellationProofId: null,
    }
    const dto = itemDto({
      row,
      payments: payments.get(row.item.id) ?? [],
      group: groupOf(row.item.id),
      asOf: horizons.get(row.item.accountId) ?? today,
      today,
    })
    return withShare(row, dto, partsOf(row.item))
  })
}

/**
 * The day each account's bank rows go up to, capped at `today`
 * (`accountHorizons`, read without a label): an expected charge is no data.
 */
async function storedHorizons(
  executor: Executor,
  accountIds: string[],
  today: string,
): Promise<Map<string, string>> {
  const t = transactionsTable
  const rows = await executor
    .select({
      accountId: sql<string>`${t.accountId}`,
      last: sql<string>`least(max(${t.bookingDate}), ${today}::date)::text`,
    })
    .from(t)
    .where(
      and(inArray(t.accountId, accountIds), isNull(t.expectedRecurringItemId)),
    )
    .groupBy(t.accountId)
  return new Map(rows.map((row) => [row.accountId, row.last]))
}

/** Payments of the prepaid items among `itemIds`, oldest first. */
async function prepaidPayments(
  executor: Executor,
  itemIds: readonly string[],
): Promise<Map<string, PrepaidPayment[]>> {
  const payments = new Map<string, PrepaidPayment[]>()
  if (itemIds.length === 0) return payments
  const rows = await executor
    .select({
      itemId: transactionsTable.prepaidItemId,
      transactionId: transactionsTable.id,
      date: transactionsTable.bookingDate,
      amountCents: transactionsTable.amountCents,
    })
    .from(transactionsTable)
    .where(
      and(
        isNotNull(transactionsTable.prepaidItemId),
        inArray(transactionsTable.prepaidItemId, [...itemIds]),
      ),
    )
    .orderBy(asc(transactionsTable.bookingDate), asc(transactionsTable.id))
  for (const row of rows) {
    const list = payments.get(row.itemId!) ?? []
    list.push({
      transactionId: row.transactionId,
      date: row.date,
      amountCents: Math.abs(row.amountCents),
    })
    payments.set(row.itemId!, list)
  }
  return payments
}

/**
 * The share of an item shared with a contact (#359), else its category's
 * parts (#1879), and the owner's part of its cost: each charge minus what
 * the others owe on it, spread like the charge.
 */
function withShare(
  row: ItemRow,
  dto: BaseItemDto,
  parts: RecurringCategoryPartDto[],
): RecurringItemDto {
  const { item } = row
  const price = dto.typicalAmountCents
  const share =
    item.shareContactId === null || item.shareFrom === null
      ? null
      : {
          contactId: item.shareContactId,
          contactName: row.shareContactName ?? '',
          bps: item.shareBps,
          amountCents: item.shareAmountCents,
          from: item.shareFrom,
        }
  if (share === null && parts.length === 0) {
    return {
      ...dto,
      share,
      categoryParts: parts,
      ownMonthlyEquivalentCents: dto.monthlyEquivalentCents,
      ownYearlyCostCents: dto.yearlyCostCents,
    }
  }
  const own =
    price - (share ? recurringShareOf(price, share) : partsTotal(price, parts))
  return {
    ...dto,
    share,
    categoryParts: parts,
    ownMonthlyEquivalentCents:
      item.termMonths !== null
        ? prepaidMonthlyCents(own, item.termMonths)
        : monthlyEquivalentCents(own, dto.cadence),
    ownYearlyCostCents:
      item.termMonths !== null
        ? prepaidYearlyCents(own, item.termMonths)
        : yearlyCostCents(own, dto.cadence),
  }
}

/** The slug of a category, null without one. */
export async function categorySlug(
  executor: Executor,
  categoryId: string | null,
): Promise<string | null> {
  if (categoryId === null) return null
  const [category] = await executor
    .select({ slug: categoriesTable.slug })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, categoryId))
  return category?.slug ?? null
}

/**
 * 400 when `categoryId` names no category; kept from being deleted until the
 * transaction ends (#1748).
 */
export async function assertCategory(
  executor: Executor,
  categoryId: string,
): Promise<void> {
  const [category] = await executor
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, categoryId))
    .for('key share')
  if (!category) {
    throw new BadRequestException('categoryId does not match any category')
  }
}
