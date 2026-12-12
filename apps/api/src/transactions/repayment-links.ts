import { and, inArray, isNotNull, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  receivableAdvancesTable,
  receivablePaymentsTable,
} from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Whether any of these transactions is linked as a repayment (#359) or
 * paid a shared charge ahead (#1038); only through one of its split parts
 * with `splitsOnly`.
 */
export async function linkedAsRepayment(
  executor: Db | Tx,
  ids: string[],
  { splitsOnly = false }: { splitsOnly?: boolean } = {},
): Promise<boolean> {
  const where = (
    table: typeof receivablePaymentsTable | typeof receivableAdvancesTable,
  ): SQL | undefined =>
    and(
      inArray(table.transactionId, ids),
      splitsOnly ? isNotNull(table.splitId) : undefined,
    )
  const [row] = await executor.execute<{ linked: boolean }>(
    sql`select exists (select 1 from ${receivablePaymentsTable} where ${where(receivablePaymentsTable)}) or exists (select 1 from ${receivableAdvancesTable} where ${where(receivableAdvancesTable)}) as linked`,
  )
  return row?.linked === true
}
