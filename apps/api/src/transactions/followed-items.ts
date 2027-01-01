import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { seriesMerchantKey } from '#/common/labels/series-key'
import type * as schema from '#/database/schema'
import { recurringItemsTable } from '#/database/schema'
import type {
  RecurringCadence,
  TransactionKind,
} from '#/database/schema/domain-enums'
import type { TransactionRecurringItemDto } from './dto/transaction.dto'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

/** The fields of a transaction its followed item is found from. */
interface FollowedRow {
  id: string
  kind: TransactionKind
  amountCents: number
  accountId: string | null
  rawLabel: string
  prepaidItemId: string | null
  expectedRecurringItemId: string | null
  seriesItemId: string | null
}

/**
 * The confirmed item (not prepaid) following each expense's series (#784),
 * by transaction id: its account + `seriesMerchantKey`, the item an
 * expected charge stands for, or the one a bank row was joined to (#938).
 */
export async function followedItems(
  executor: Executor,
  rows: readonly FollowedRow[],
): Promise<Map<string, TransactionRecurringItemDto>> {
  const debits = rows.filter(
    (row) =>
      row.kind === 'expense' &&
      row.amountCents < 0 &&
      row.accountId !== null &&
      row.prepaidItemId === null,
  )
  const result = new Map<string, TransactionRecurringItemDto>()
  if (debits.length === 0) return result
  const r = recurringItemsTable
  const items = await executor
    .select({
      id: r.id,
      accountId: r.accountId,
      merchantKey: r.merchantKey,
      name: r.name,
      cadence: sql<RecurringCadence>`coalesce(${r.cadenceOverride}, ${r.cadence})`,
    })
    .from(r)
    .where(
      and(
        eq(r.status, 'confirmed'),
        eq(r.direction, 'debit'),
        isNull(r.termMonths),
        inArray(r.accountId, [...new Set(debits.map((d) => d.accountId!))]),
      ),
    )
  const byId = new Map(items.map((item) => [item.id, item]))
  const byKey = new Map(
    items.map((item) => [`${item.accountId}|${item.merchantKey}`, item]),
  )
  for (const row of debits) {
    const key = seriesMerchantKey(row.rawLabel, row.amountCents)
    const linked = row.expectedRecurringItemId ?? row.seriesItemId
    const item =
      (linked !== null ? byId.get(linked) : undefined) ??
      (key ? byKey.get(`${row.accountId}|${key}`) : undefined)
    if (item) {
      result.set(row.id, {
        id: item.id,
        name: item.name,
        cadence: item.cadence,
      })
    }
  }
  return result
}
