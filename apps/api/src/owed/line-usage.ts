import { and, eq, isNull, sql } from 'drizzle-orm'
import {
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
} from '#/database/schema'
import type { Executor, Line } from './owed-store'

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
  const a = receivableAdvancesTable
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
  // What it paid ahead for charges still expected (#1038) is used too.
  const [{ ahead }] = await executor
    .select({
      ahead: sql<number>`coalesce(sum(${a.amountCents}), 0)::bigint`.mapWith(
        Number,
      ),
    })
    .from(a)
    .where(
      and(
        eq(a.transactionId, line.transactionId),
        line.splitId === null ? isNull(a.splitId) : eq(a.splitId, line.splitId),
      ),
    )
  return linked + ahead
}
