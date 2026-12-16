import { BadRequestException } from '@nestjs/common'
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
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
import { recurringShareOf } from '#/common/shares'
import {
  accountHorizons,
  groupTransactions,
  monthlyEquivalentCents,
  seriesKey,
  yearlyCostCents,
} from './detect.rules'
import type { RecurringItemDto } from './dto/recurring.dto'
import {
  type BaseItemDto,
  itemDto,
  type ItemRow,
  type PrepaidPayment,
} from './item-dto'
import { prepaidMonthlyCents, prepaidYearlyCents } from './prepaid'
import { byName } from './recurring-text'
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
    return withShare(row, dto)
  })
}

/**
 * Items as their last detection left them, without reading a label, a
 * note or a name under the user's key (#749): for a job, which runs
 * without the key. Enough to create expected charges (the next date, the
 * amount, the account, the name and the category), not to show them.
 */
export async function readStoredItems(
  executor: Executor,
  where: SQL | undefined,
  today: string,
): Promise<BaseItemDto[]> {
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const { notes, name, merchantKey, ...columns } =
    getTableColumns(recurringItemsTable)
  /* eslint-enable @typescript-eslint/no-unused-vars */
  const rows = await executor
    .select({ item: columns, accountName: accountsTable.name })
    .from(recurringItemsTable)
    .innerJoin(
      accountsTable,
      eq(accountsTable.id, recurringItemsTable.accountId),
    )
    .where(where)
  return rows.map((row) =>
    itemDto({
      row: {
        // Under the user's key (#839): the expected charges take the
        // copies of the name instead.
        item: { ...row.item, notes: null, name: '', merchantKey: '' },
        accountName: row.accountName,
        shareContactName: null,
        categorySlug: null,
        categoryName: null,
        categoryColor: null,
        categoryIcon: null,
        cancellationProofId: null,
      },
      payments: [],
      group: undefined,
      asOf: today,
      today,
    }),
  )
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
 * The share of an item shared with a contact (#359) and the owner's part
 * of its cost: each charge minus their share, spread like the charge.
 */
function withShare(row: ItemRow, dto: BaseItemDto): RecurringItemDto {
  const { item } = row
  if (item.shareContactId === null || item.shareFrom === null) {
    return {
      ...dto,
      share: null,
      ownMonthlyEquivalentCents: dto.monthlyEquivalentCents,
      ownYearlyCostCents: dto.yearlyCostCents,
    }
  }
  const own =
    dto.typicalAmountCents -
    recurringShareOf(dto.typicalAmountCents, {
      bps: item.shareBps,
      amountCents: item.shareAmountCents,
    })
  return {
    ...dto,
    share: {
      contactId: item.shareContactId,
      contactName: row.shareContactName ?? '',
      bps: item.shareBps,
      amountCents: item.shareAmountCents,
      from: item.shareFrom,
    },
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

/** 400 when `categoryId` names no category. */
export async function assertCategory(
  executor: Executor,
  categoryId: string,
): Promise<void> {
  if ((await categorySlug(executor, categoryId)) === null) {
    throw new BadRequestException('categoryId does not match any category')
  }
}
