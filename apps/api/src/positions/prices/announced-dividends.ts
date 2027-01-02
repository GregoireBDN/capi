import { inArray, sql } from 'drizzle-orm'
import { fitsNumeric } from '#/common/decimal'
import {
  accountsTable,
  announcedDividendsTable,
  securitiesTable,
} from '#/database/schema'
import {
  type Executor,
  loadStatements,
  securityIdsOf,
} from '../positions.repository'
import { statementOn } from '../valuation'
import type { AnnouncedDividend } from './security-price-provider'

/** `announced_dividends.amount_per_share` is `numeric(38, 12)`. */
const AMOUNT_INTEGER_DIGITS = 26
const AMOUNT_SCALE = 12

/** The securities the user's accounts held at some point since a day. */
export async function heldSince(
  db: Executor,
  since: string,
): Promise<{ id: string; isin: string }[]> {
  const accounts = await db.select({ id: accountsTable.id }).from(accountsTable)
  const statements = await loadStatements(
    db,
    accounts.map((account) => account.id),
  )
  const held = [...statements.values()].flatMap((list) => {
    const first = statementOn(list, since)
    return list.filter(({ asOf }) => asOf >= (first?.asOf ?? since))
  })
  const ids = securityIdsOf(held)
  if (ids.length === 0) return []
  return db
    .select({ id: securitiesTable.id, isin: securitiesTable.isin })
    .from(securitiesTable)
    .where(inArray(securitiesTable.id, ids))
}

/**
 * Keeps what a security paid (#1658): a dividend already known takes the
 * source's corrections and keeps its id, so a « Pas reçu » stays. Those to
 * come are left for a later reading.
 */
export async function saveAnnounced(
  db: Executor,
  {
    securityId,
    announced,
    today,
  }: {
    securityId: string
    announced: readonly AnnouncedDividend[]
    today: string
  },
): Promise<number> {
  const a = announcedDividendsTable
  const rows = announced.filter(
    ({ exDay, amountPerShare }) =>
      exDay <= today &&
      fitsNumeric(amountPerShare, AMOUNT_INTEGER_DIGITS, AMOUNT_SCALE),
  )
  if (rows.length === 0) return 0
  const written = await db
    .insert(a)
    .values(rows.map((row) => ({ ...row, securityId })))
    .onConflictDoUpdate({
      target: [a.userId, a.securityId, a.exDay],
      set: {
        paidOn: sql`excluded.paid_on`,
        amountPerShare: sql`excluded.amount_per_share`,
        currency: sql`excluded.currency`,
      },
      setWhere: sql`(${a.paidOn}, ${a.amountPerShare}, ${a.currency}) is distinct from (excluded.paid_on, excluded.amount_per_share, excluded.currency)`,
    })
    .returning({ id: a.id })
  return written.length
}
