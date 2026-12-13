import { NotFoundException } from '@nestjs/common'
import { and, eq, inArray, sql } from 'drizzle-orm'
import type { AnyPgColumn, AnyPgTable } from 'drizzle-orm/pg-core'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  balanceSnapshotsTable,
  categorizationRulesTable,
  cryptoHoldingsTable,
  cryptoImportsTable,
  cryptoWalletKeysTable,
  cryptoWalletTokensTable,
  dividendsTable,
  envelopeMovementsTable,
  importsTable,
  monthClosesTable,
  positionStatementsTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { deletePaymentsOfShares } from '#/owed'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

export interface AccountDeletionPreview {
  transactions: number
  imports: number
  snapshots: number
  cryptoHoldings: number
  positionStatements: number
  dividends: number
  walletKeys: number
  recurringItems: number
  rules: number
  envelopeMovements: number
  closedMonths: number
}

/** What deleting the account would delete, counted (#297). */
export async function countDeletion(
  executor: Executor,
  id: string,
): Promise<AccountDeletionPreview> {
  const [account] = await executor
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(eq(accountsTable.id, id))
    .limit(1)
  if (!account) throw new NotFoundException('Account not found')

  const countOf = (table: AnyPgTable & { accountId: AnyPgColumn }) =>
    sql<number>`(select count(*)::int from ${table} where ${table.accountId} = ${id})`
  const t = transactionsTable
  const s = balanceSnapshotsTable
  const [row] = await executor
    .select({
      transactions: countOf(t),
      imports: sql<number>`${countOf(importsTable)} + ${countOf(cryptoImportsTable)}`,
      snapshots: countOf(s),
      cryptoHoldings: countOf(cryptoHoldingsTable),
      positionStatements: countOf(positionStatementsTable),
      dividends: countOf(dividendsTable),
      walletKeys: sql<number>`${countOf(cryptoWalletKeysTable)} + ${countOf(cryptoWalletTokensTable)}`,
      recurringItems: countOf(recurringItemsTable),
      rules: countOf(categorizationRulesTable),
      envelopeMovements: countOf(envelopeMovementsTable),
      closedMonths: sql<number>`(
        select count(*)::int from ${monthClosesTable}
        where ${monthClosesTable.closedAt} is not null
          and ${monthClosesTable.month} in (
            select to_char(${t.bookingDate}, 'YYYY-MM') from ${t}
            where ${t.accountId} = ${id}
            union
            select to_char(${s.date}, 'YYYY-MM') from ${s}
            where ${s.accountId} = ${id}
          )
      )`,
    })
    .from(accountsTable)
    .where(eq(accountsTable.id, id))
  return row
}

/** Deletes the account and what belongs to it, in the caller's transaction. */
export async function deleteAccountRows(tx: Tx, id: string): Promise<void> {
  const [account] = await tx
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(eq(accountsTable.id, id))
    .for('update')
  if (!account) throw new NotFoundException('Account not found')

  const t = transactionsTable
  // Envelope transfers touching the account lose both legs (ADR 0008):
  // a leg left on the other account would not balance.
  const m = envelopeMovementsTable
  await tx.delete(m).where(
    inArray(
      m.transactionId,
      tx
        .select({ id: m.transactionId })
        .from(m)
        .where(and(eq(m.accountId, id), eq(m.reason, 'transfer'))),
    ),
  )
  // Shares on its expenses go with them, repayments included; the
  // database refuses that anywhere else (#438).
  await deletePaymentsOfShares(
    tx,
    tx.select({ id: t.id }).from(t).where(eq(t.accountId, id)),
  )
  await tx
    .delete(transactionSplitsTable)
    .where(
      inArray(
        transactionSplitsTable.transactionId,
        tx.select({ id: t.id }).from(t).where(eq(t.accountId, id)),
      ),
    )
  await tx.delete(t).where(eq(t.accountId, id))
  await tx.delete(importsTable).where(eq(importsTable.accountId, id))
  // Their movements go with them (cascade).
  await tx
    .delete(cryptoImportsTable)
    .where(eq(cryptoImportsTable.accountId, id))
  await tx
    .delete(recurringItemsTable)
    .where(eq(recurringItemsTable.accountId, id))
  await tx
    .delete(balanceSnapshotsTable)
    .where(eq(balanceSnapshotsTable.accountId, id))
  await tx.delete(accountsTable).where(eq(accountsTable.id, id))
}
