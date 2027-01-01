import * as schema from '#/database/schema'
import { BadRequestException } from '@nestjs/common'
import { and, asc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { receivableState } from '#/common/receivable-state.rules'
import {
  contactsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import {
  type TransactionRepaymentDto,
  type TransactionShareDto,
} from './dto/transaction.dto'
import { notMadeByCategory } from '#/database/category-share-release'
import { linkedAsRepayment } from './repayment-links'
import type { TransactionSet } from './transaction-changes'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

/**
 * Who owes what on these transactions, and the parts of them linked as
 * repayments (#359).
 */
export async function owedOf(executor: Executor, ids: string[]) {
  const r = receivablesTable
  const p = receivablePaymentsTable
  const paid = executor
    .select({
      receivableId: p.receivableId,
      paidCents: sql<number>`sum(${p.amountCents})`.as('paid_cents'),
    })
    .from(p)
    .groupBy(p.receivableId)
    .as('paid')
  const [shareRows, repaymentRows] = await Promise.all([
    executor
      .select({
        id: r.id,
        transactionId: r.transactionId,
        direction: r.direction,
        contactId: r.contactId,
        contactName: contactsTable.name,
        splitId: r.splitId,
        amountCents: r.amountCents,
        billCents: r.billCents,
        forgivenCents: r.forgivenCents,
        origin: r.origin,
        repaidCents:
          sql<number>`coalesce(${paid.paidCents}, 0)::bigint`.mapWith(Number),
      })
      .from(r)
      .innerJoin(contactsTable, eq(contactsTable.id, r.contactId))
      .leftJoin(paid, eq(paid.receivableId, r.id))
      .where(inArray(r.transactionId, ids))
      .orderBy(asc(r.createdAt), asc(r.id)),
    executor
      .select({
        id: p.id,
        transactionId: sql<string>`${p.transactionId}`,
        receivableId: p.receivableId,
        direction: r.direction,
        contactId: r.contactId,
        contactName: contactsTable.name,
        splitId: p.splitId,
        amountCents: p.amountCents,
      })
      .from(p)
      .innerJoin(r, eq(r.id, p.receivableId))
      .innerJoin(contactsTable, eq(contactsTable.id, r.contactId))
      .where(inArray(p.transactionId, ids))
      .orderBy(asc(p.createdAt), asc(p.id)),
  ])
  const shares = new Map<string, TransactionShareDto[]>()
  for (const { transactionId, ...row } of shareRows) {
    const list = shares.get(transactionId) ?? []
    list.push({ ...row, state: receivableState(row) })
    shares.set(transactionId, list)
  }
  const repayments = new Map<string, TransactionRepaymentDto[]>()
  for (const { transactionId, ...row } of repaymentRows) {
    const list = repayments.get(transactionId) ?? []
    list.push(row)
    repayments.set(transactionId, list)
  }
  return { shares, repayments }
}

/**
 * Changes refused on a transaction that money owed hangs on (#359): its
 * kind away from an expense while it is shared or paid by a contact, away
 * from an income while it is shared (#950), and
 * a category for the whole of a split one whose parts carry shares or
 * repayments (the parts would go).
 */
export async function assertOwedAllows(
  executor: Executor,
  ids: string[],
  set: TransactionSet,
) {
  if (ids.length === 0) return
  const kindChanges = typeof set.kind === 'string'
  const dropsSplits = set.categoryId !== undefined
  if (!kindChanges && !dropsSplits) return
  if (kindChanges && set.kind !== 'income') {
    // An income shared with someone (#950) stays an income.
    const [shared] = await executor
      .select({ id: receivablesTable.id })
      .from(receivablesTable)
      .innerJoin(
        transactionsTable,
        eq(transactionsTable.id, receivablesTable.transactionId),
      )
      .where(
        and(
          inArray(receivablesTable.transactionId, ids),
          eq(receivablesTable.direction, 'i_owe'),
          isNotNull(transactionsTable.accountId),
        ),
      )
      .limit(1)
    if (shared) {
      throw new BadRequestException('The income is shared: it stays an income')
    }
  }
  if (kindChanges && set.kind !== 'expense') {
    const [shared] = await executor
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(
        and(
          inArray(transactionsTable.id, ids),
          or(
            isNotNull(transactionsTable.paidByContactId),
            // One its category made goes with the category (#1879).
            sql`exists (select 1 from ${receivablesTable} where ${receivablesTable.transactionId} = ${transactionsTable.id} and ${receivablesTable.direction} = 'owed_to_me' and ${notMadeByCategory()})`,
          ),
        ),
      )
      .limit(1)
    if (shared) {
      throw new BadRequestException(
        'The expense is shared or paid by a contact: it stays an expense',
      )
    }
  }
  if (dropsSplits) {
    const [bound] = await executor
      .select({ id: receivablesTable.id })
      .from(receivablesTable)
      .where(
        and(
          inArray(receivablesTable.transactionId, ids),
          isNotNull(receivablesTable.splitId),
          notMadeByCategory(),
        ),
      )
      .limit(1)
    const linked = await linkedAsRepayment(executor, ids, {
      splitsOnly: true,
    })
    if (bound || linked) {
      throw new BadRequestException(
        'A part of this split is shared or linked to a repayment: remove that first',
      )
    }
  }
}

/** Splitting is refused while shares or repayments hang on it (#359). */
export async function assertNotOwed(executor: Executor, ids: string[]) {
  const [shared] = await executor
    .select({ id: receivablesTable.id })
    .from(receivablesTable)
    .where(inArray(receivablesTable.transactionId, ids))
    .limit(1)
  if (shared || (await linkedAsRepayment(executor, ids))) {
    throw new BadRequestException(
      'The transaction is shared or linked to a repayment: remove that first',
    )
  }
}

/**
 * A new amount must still carry what hangs on the transaction (#359): the
 * shares on it and the repayments taken from it, in the same direction.
 */
export async function assertCarries(
  executor: Executor,
  id: string,
  amountCents: number,
) {
  const [row] = await executor
    .select({
      shares:
        sql<number>`coalesce((select sum(${receivablesTable.amountCents}) from ${receivablesTable} where ${receivablesTable.transactionId} = ${id} and ${receivablesTable.direction} = 'owed_to_me'), 0)::bigint`.mapWith(
          Number,
        ),
      linked:
        sql<number>`coalesce((select sum(${receivablePaymentsTable.amountCents}) from ${receivablePaymentsTable} where ${receivablePaymentsTable.transactionId} = ${id}), 0)::bigint + coalesce((select sum(${receivableAdvancesTable.amountCents}) from ${receivableAdvancesTable} where ${receivableAdvancesTable.transactionId} = ${id}), 0)::bigint`.mapWith(
          Number,
        ),
      sign: sql<number>`(select sign(${transactionsTable.amountCents}) from ${transactionsTable} where ${transactionsTable.id} = ${id})`.mapWith(
        Number,
      ),
    })
    .from(sql`(select 1) as one`)
  const carried = row.shares + row.linked
  if (carried === 0) return
  if (Math.sign(amountCents) !== row.sign || Math.abs(amountCents) < carried) {
    throw new BadRequestException(
      'The amount must still cover what is shared or linked on it',
    )
  }
}
