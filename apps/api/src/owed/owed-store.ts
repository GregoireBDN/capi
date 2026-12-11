import { BadRequestException, NotFoundException } from '@nestjs/common'
import { and, asc, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  contactsTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { ReceivableDirection } from '#/database/schema/domain-enums'
import type { TransactionDto } from '#/transactions/dto/transaction.dto'
import { labelColumns, withShownLabel } from '#/transactions/shown-label'
import type { ReceivableDto, ReceivablePaymentDto } from './dto/owed.dto'
import type { LinkedService } from './linked/linked.service'
import { leftCents, receivableState } from './state'

/**
 * What the money-owed services (`OwedService`, `ContactsService`,
 * `RepaymentsService`, `OffsetsService`) read and write alike (#814): the
 * receivables with what was paid on them, a transaction's line and what it
 * already carries, and the write that keeps linked contacts up to date.
 */

export type Db = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

/** A transaction line: the transaction, or one part of a split. */
export interface Line {
  transactionId: string
  splitId: string | null
  accountId: string | null
  paidByContactId: string | null
  kind: TransactionDto['kind']
  bookingDate: string
  /** Signed cents of the line. */
  amountCents: number
  label: string
  /** The bank's label, matched with a contact's bank words. */
  rawLabel: string
}

export type ReceivableRow = {
  id: string
  direction: ReceivableDirection
  transactionId: string
  splitId: string | null
  contactId: string
  amountCents: number
  billCents: number | null
  origin: 'manual' | 'recurring'
  recurringItemId: string | null
  note: string | null
  forgivenCents: number
  forgivenAt: Date | null
  forgivenNote: string | null
  repaidCents: number
  bookingDate: string
  /** What the owner owes on an income he shares (#950), not on a bill. */
  income: boolean
}

/** Paid so far on each receivable. */
export const paidSubquery = (executor: Executor) =>
  executor
    .select({
      receivableId: receivablePaymentsTable.receivableId,
      paidCents:
        sql<number>`coalesce(sum(${receivablePaymentsTable.amountCents}), 0)::bigint`
          .mapWith(Number)
          .as('paid_cents'),
    })
    .from(receivablePaymentsTable)
    .groupBy(receivablePaymentsTable.receivableId)
    .as('paid')

/**
 * A write to money owed, in one database transaction that ends by
 * bringing the owner's side of every linked contact up to date (#561), so
 * what he notes reaches the other side as soon as it is saved.
 */
export function writeOwed<T>(
  database: DatabaseService,
  linked: LinkedService,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return database.db.transaction(async (tx) => {
    const result = await fn(tx)
    await linked.sync(tx)
    return result
  })
}

/** Brings the owner's side of every linked contact up to date (#561). */
export async function syncLinked(
  database: DatabaseService,
  linked: LinkedService,
  now: Date,
): Promise<void> {
  await database.db.transaction((tx) => linked.sync(tx, now))
}

/** Receivables with what was paid on them and their expense's day. */
export async function receivableRows(
  executor: Executor,
  where?: SQL,
  { lock = false }: { lock?: boolean } = {},
): Promise<ReceivableRow[]> {
  if (lock) {
    // Lock the items first, then read them with their payments.
    await executor
      .select({ id: receivablesTable.id })
      .from(receivablesTable)
      .where(where)
      .for('update')
  }
  const paid = paidSubquery(executor)
  const r = receivablesTable
  return executor
    .select({
      id: r.id,
      direction: r.direction,
      transactionId: r.transactionId,
      splitId: r.splitId,
      contactId: r.contactId,
      amountCents: r.amountCents,
      billCents: r.billCents,
      origin: r.origin,
      recurringItemId: r.recurringItemId,
      note: r.note,
      forgivenCents: r.forgivenCents,
      forgivenAt: r.forgivenAt,
      forgivenNote: r.forgivenNote,
      repaidCents: sql<number>`coalesce(${paid.paidCents}, 0)`.mapWith(Number),
      bookingDate: transactionsTable.bookingDate,
      income: sql<boolean>`(${r.direction} = 'i_owe' and ${transactionsTable.accountId} is not null)`,
    })
    .from(r)
    .innerJoin(transactionsTable, eq(transactionsTable.id, r.transactionId))
    .leftJoin(paid, eq(paid.receivableId, r.id))
    .where(where)
}

export async function toReceivables(
  linked: LinkedService,
  executor: Executor,
  rows: ReceivableRow[],
): Promise<ReceivableDto[]> {
  if (rows.length === 0) return []
  const t = transactionsTable
  const s = transactionSplitsTable
  const details = await executor
    .select({
      id: receivablesTable.id,
      ...labelColumns,
      lineCents:
        sql<number>`abs(coalesce(${s.amountCents}, ${t.amountCents}))`.mapWith(
          Number,
        ),
      categoryId: categoriesTable.id,
      categoryName: categoriesTable.name,
      categoryColor: categoriesTable.color,
      categoryIcon: categoriesTable.icon,
      contactName: contactsTable.name,
    })
    .from(receivablesTable)
    .innerJoin(t, eq(t.id, receivablesTable.transactionId))
    .innerJoin(contactsTable, eq(contactsTable.id, receivablesTable.contactId))
    .leftJoin(s, eq(s.id, receivablesTable.splitId))
    .leftJoin(
      categoriesTable,
      eq(categoriesTable.id, sql`coalesce(${s.categoryId}, ${t.categoryId})`),
    )
    .where(
      inArray(
        receivablesTable.id,
        rows.map((row) => row.id),
      ),
    )
  const detailById = new Map(details.map((d) => [d.id, withShownLabel(d)]))
  const p = receivablePaymentsTable
  const payments = await executor
    .select({
      id: p.id,
      receivableId: p.receivableId,
      transactionId: p.transactionId,
      amountCents: p.amountCents,
      paidOn: p.paidOn,
      note: p.note,
      ...labelColumns,
      offsetId: p.offsetId,
      mirrored: p.mirrored,
    })
    .from(p)
    .leftJoin(t, eq(t.id, p.transactionId))
    .where(
      inArray(
        p.receivableId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(p.paidOn), asc(p.createdAt))
  const paymentsBy = new Map<string, ReceivablePaymentDto[]>()
  for (const payment of payments.map(withShownLabel)) {
    const list = paymentsBy.get(payment.receivableId) ?? []
    list.push(payment)
    paymentsBy.set(payment.receivableId, list)
  }
  const claims = await linked.claimsOf(
    executor,
    rows.map((row) => row.id),
  )
  return rows.map((row) => {
    const detail = detailById.get(row.id)!
    return {
      id: row.id,
      direction: row.direction,
      contactId: row.contactId,
      contactName: detail.contactName,
      transactionId: row.transactionId,
      splitId: row.splitId,
      bookingDate: row.bookingDate,
      label: detail.label,
      category:
        detail.categoryId === null
          ? null
          : {
              id: detail.categoryId,
              name: detail.categoryName!,
              color: detail.categoryColor,
              icon: detail.categoryIcon,
            },
      expenseCents: detail.lineCents,
      amountCents: row.amountCents,
      billCents: row.billCents,
      repaidCents: row.repaidCents,
      leftCents: leftCents(row),
      state: receivableState(row),
      forgivenCents: row.forgivenCents,
      forgivenAt: row.forgivenAt,
      forgivenNote: row.forgivenNote,
      note: row.note,
      origin: row.origin,
      recurringItemId: row.recurringItemId,
      income: row.income,
      payments: paymentsBy.get(row.id) ?? [],
      shared: claims.get(row.id) ?? null,
    }
  })
}

/** Locks a transaction and reads one of its lines. */
export async function lockLine(
  executor: Executor,
  transactionId: string,
  splitId: string | undefined,
  lock = true,
): Promise<Line> {
  const query = executor
    .select({
      id: transactionsTable.id,
      accountId: transactionsTable.accountId,
      paidByContactId: transactionsTable.paidByContactId,
      kind: transactionsTable.kind,
      bookingDate: transactionsTable.bookingDate,
      amountCents: transactionsTable.amountCents,
      ...labelColumns,
      rawLabel: transactionsTable.rawLabel,
    })
    .from(transactionsTable)
    .where(eq(transactionsTable.id, transactionId))
  const [found] = lock ? await query.for('update') : await query
  const row = found && withShownLabel(found)
  if (!row) throw new NotFoundException('Transaction not found')
  const parts = await executor
    .select({
      id: transactionSplitsTable.id,
      amountCents: transactionSplitsTable.amountCents,
    })
    .from(transactionSplitsTable)
    .where(eq(transactionSplitsTable.transactionId, transactionId))
  let amountCents = row.amountCents
  if (parts.length > 0) {
    const part = parts.find((p) => p.id === splitId)
    if (!part) {
      throw new BadRequestException(
        'The transaction is split: give the splitId of the part',
      )
    }
    amountCents = part.amountCents
  } else if (splitId !== undefined) {
    throw new BadRequestException('The transaction is not split')
  }
  return {
    transactionId,
    splitId: parts.length > 0 ? splitId! : null,
    accountId: row.accountId,
    paidByContactId: row.paidByContactId,
    kind: row.kind,
    bookingDate: row.bookingDate,
    amountCents,
    label: row.label,
    rawLabel: row.rawLabel,
  }
}

/** An expense the owner paid from one of his accounts, to share. */
export async function expenseLine(
  tx: Tx,
  transactionId: string,
  splitId: string | undefined,
): Promise<Line> {
  const line = await lockLine(tx, transactionId, splitId)
  if (line.accountId === null) {
    throw new BadRequestException(
      'An expense paid by a contact is not shared: it is what the owner owes',
    )
  }
  if (line.kind !== 'expense' || line.amountCents >= 0) {
    throw new BadRequestException('Only money out on an expense is shared')
  }
  return line
}

/**
 * A line the owner shares with someone (#950): money out on an expense he
 * paid (`owed_to_me`, « J’ai payé pour quelqu’un »), or money in on an
 * income that is partly someone else's (`i_owe`, « Partager ce revenu »:
 * the housing benefit for two). Both from one of his accounts.
 */
export async function shareLine(
  tx: Tx,
  transactionId: string,
  splitId: string | undefined,
): Promise<Line & { direction: ReceivableDirection }> {
  const line = await lockLine(tx, transactionId, splitId)
  if (line.accountId === null) {
    throw new BadRequestException(
      'An expense paid by a contact is not shared: it is what the owner owes',
    )
  }
  if (line.kind === 'expense' && line.amountCents < 0) {
    return { ...line, direction: 'owed_to_me' }
  }
  if (line.kind === 'income' && line.amountCents > 0) {
    return { ...line, direction: 'i_owe' }
  }
  throw new BadRequestException(
    'Only money out on an expense or money in on an income is shared',
  )
}

/**
 * What a line already carries: the shares on it (what a contact owes on
 * money out, what the owner owes on money in, #950) and the repayments
 * taken from it. Both together never exceed the line.
 */
export async function usedOnLine(
  executor: Executor,
  line: Line,
  { sharesToo = true }: { sharesToo?: boolean } = {},
): Promise<number> {
  const splitMatch = (column: typeof receivablesTable.splitId) =>
    line.splitId === null ? isNull(column) : eq(column, line.splitId)
  const linked = await linkedFromLine(executor, line)
  if (!sharesToo) return linked
  const direction = line.amountCents < 0 ? 'owed_to_me' : 'i_owe'
  if (direction === 'i_owe' && line.accountId === null) return linked
  const [{ shares }] = await executor
    .select({
      shares:
        sql<number>`coalesce(sum(${receivablesTable.amountCents}), 0)::bigint`.mapWith(
          Number,
        ),
    })
    .from(receivablesTable)
    .where(
      and(
        eq(receivablesTable.transactionId, line.transactionId),
        eq(receivablesTable.direction, direction),
        splitMatch(receivablesTable.splitId),
      ),
    )
  return linked + shares
}

/** Repayments already taken from a line. */
export async function linkedFromLine(
  executor: Executor,
  line: Line,
): Promise<number> {
  const p = receivablePaymentsTable
  const [{ linked }] = await executor
    .select({
      linked: sql<number>`coalesce(sum(${p.amountCents}), 0)::bigint`.mapWith(
        Number,
      ),
    })
    .from(p)
    .where(
      and(
        eq(p.transactionId, line.transactionId),
        line.splitId === null ? isNull(p.splitId) : eq(p.splitId, line.splitId),
      ),
    )
  return linked
}

/** A contact by id (404 when none). */
export async function requireContact(executor: Executor, id: string) {
  const [row] = await executor
    .select()
    .from(contactsTable)
    .where(eq(contactsTable.id, id))
  if (!row) throw new NotFoundException('Contact not found')
  return row
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}
