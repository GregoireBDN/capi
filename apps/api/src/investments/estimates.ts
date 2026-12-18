import { and, asc, eq, inArray, isNull, ne } from 'drizzle-orm'
import { accountsTable, balanceSnapshotsTable } from '#/database/schema'
import { ESTIMATED_ACCOUNT_TYPES } from '#/database/schema/domain-enums'
import { estimateMonthEnds, type RealValue } from './estimates.rules'
import { type Executor, linkedFlows } from './snapshot-store'

const s = balanceSnapshotsTable

/**
 * Rewrites the estimated month ends (#939) of the owner's open accounts that
 * take them (`ESTIMATED_ACCOUNT_TYPES`), or of `accountIds` only: their
 * estimates are dropped, then written again from their real values
 * (`estimateMonthEnds`). Run by the daily job and after a value is typed or
 * deleted; a real value written anywhere else drops the estimates on or
 * before its day by itself (database trigger), the next run writing the
 * later ones again. Returns the number of estimates written (counts only
 * are ever logged).
 */
export async function refreshEstimates(
  executor: Executor,
  today: string,
  accountIds?: readonly string[],
): Promise<number> {
  const accounts = await executor
    .select({
      id: accountsTable.id,
      type: accountsTable.type,
      userId: accountsTable.userId,
    })
    .from(accountsTable)
    .where(
      and(
        inArray(accountsTable.type, [...ESTIMATED_ACCOUNT_TYPES]),
        // An archived account's history is frozen.
        isNull(accountsTable.archivedAt),
        accountIds === undefined
          ? undefined
          : inArray(accountsTable.id, [...accountIds]),
      ),
    )
  if (accounts.length === 0) return 0
  const ids = accounts.map((account) => account.id)
  const [rows, flows] = await Promise.all([
    executor
      .select({
        accountId: s.accountId,
        date: s.date,
        valueCents: s.valueCents,
        contributionsCents: s.contributionsCents,
      })
      .from(s)
      .where(and(inArray(s.accountId, ids), ne(s.source, 'estimated')))
      .orderBy(asc(s.date)),
    linkedFlows(executor, accounts),
  ])
  const values = new Map<string, RealValue[]>()
  for (const row of rows) {
    values.set(row.accountId, [...(values.get(row.accountId) ?? []), row])
  }
  await executor
    .delete(s)
    .where(and(inArray(s.accountId, ids), eq(s.source, 'estimated')))
  const estimates = accounts.flatMap((account) =>
    estimateMonthEnds({
      type: account.type,
      values: values.get(account.id) ?? [],
      flows: flows.get(account.id) ?? [],
      today,
    }).map((estimate) => ({
      // Its owner's, also where row-level security is bypassed (dev role).
      userId: account.userId,
      accountId: account.id,
      ...estimate,
      source: 'estimated' as const,
    })),
  )
  if (estimates.length === 0) return 0
  await executor.insert(s).values(estimates)
  return estimates.length
}
