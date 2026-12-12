import { desc, eq, sql } from 'drizzle-orm'
import {
  accountsTable,
  envelopeCategoriesTable,
  envelopeOfferDismissalsTable,
  envelopeSplitKeysTable,
  transactionLinesView,
  transactionsTable,
} from '#/database/schema'
import type { EnvelopeOfferDto, EnvelopeOffersDto } from './dto/envelope.dto'
import {
  e,
  type Executor,
  type Holdings,
  holdings,
  key,
  m,
  splitByKey,
} from './envelope-store'

/** Most offers of each kind returned at once, newest first. */
const OFFERS_LIMIT = 100

const t = transactionsTable
const columns = {
  transactionId: t.id,
  accountId: t.accountId,
  bookingDate: t.bookingDate,
  amountCents: t.amountCents,
  label: t.rawLabel,
  categoryId: t.categoryId,
  counterpartAccountId: t.counterpartAccountId,
}
const open = sql`not exists (select 1 from ${envelopeOfferDismissalsTable} d where d.transaction_id = ${t.id})`
const attached = (reasons: string) =>
  sql`exists (select 1 from ${m} x where x.transaction_id = ${t.id} and x.reason in (${sql.raw(reasons)}))`

type OfferRow = {
  transactionId: string
  accountId: string | null
  bookingDate: string
  amountCents: number
  label: string
  categoryId: string | null
  counterpartAccountId: string | null
}
type Holder = { envelopeId: string; name: string; amountCents: number }

/**
 * Savings that entered the app after the account's key was set, not the
 * arriving side of a transfer that already carries one.
 */
function savingRows(executor: Executor, toleranceDays: number) {
  return executor
    .select(columns)
    .from(t)
    .where(
      sql`${t.amountCents} > 0 and ${t.kind} in ('income', 'transfer') and ${open}
          and not ${attached("'split'")}
          and ${t.createdAt} >= (select min(k.created_at) from ${envelopeSplitKeysTable} k where k.account_id = ${t.accountId})
          and not exists (
            select 1 from ${m} x join ${t} o on o.id = x.transaction_id
            where x.reason = 'transfer' and x.account_id = ${t.accountId} and x.amount_cents > 0
              and o.account_id = ${t.counterpartAccountId} and o.amount_cents = -${t.amountCents}
              and abs(o.booking_date - ${t.bookingDate}) <= ${toleranceDays}
          )`,
    )
    .orderBy(desc(t.bookingDate), desc(t.id))
    .limit(OFFERS_LIMIT)
}

/** Transfers out, booked once an envelope existed (per envelope later). */
function transferRows(executor: Executor) {
  return executor
    .select(columns)
    .from(t)
    .where(
      // Only towards a checking account (« je rapatrie pour payer »,
      // #430): a move to savings or an investment is not an envelope's.
      sql`${t.kind} = 'transfer' and ${t.amountCents} < 0 and ${t.counterpartAccountId} is not null and ${open}
          and exists (select 1 from ${accountsTable} c where c.id = ${t.counterpartAccountId} and c.type = 'checking')
          and not ${attached("'transfer'")}
          and ${t.bookingDate} >= (select min((y.created_at at time zone 'Europe/Paris')::date) from ${e} y where y.archived_at is null)`,
    )
    .orderBy(desc(t.bookingDate), desc(t.id))
    .limit(OFFERS_LIMIT)
}

/** Expenses in an envelope's categories, booked since it exists. */
function expenseRows(executor: Executor) {
  return executor
    .selectDistinct({
      ...columns,
      envelopeId: envelopeCategoriesTable.envelopeId,
    })
    .from(t)
    .innerJoin(transactionLinesView, eq(transactionLinesView.id, t.id))
    .innerJoin(
      envelopeCategoriesTable,
      eq(envelopeCategoriesTable.categoryId, transactionLinesView.categoryId),
    )
    .innerJoin(e, eq(e.id, envelopeCategoriesTable.envelopeId))
    .where(
      sql`${t.kind} = 'expense' and ${t.amountCents} < 0 and ${t.accountId} is not null and ${open}
          and not ${attached("'spend'")}
          and ${t.bookingDate} >= (${e.createdAt} at time zone 'Europe/Paris')::date`,
    )
    .orderBy(desc(t.bookingDate), desc(t.id))
    .limit(OFFERS_LIMIT * 5)
}

/** The envelopes' names, which are active, and the day each was created. */
async function envelopeNames(executor: Executor) {
  const names = await executor
    .select({
      id: e.id,
      name: e.name,
      archivedAt: e.archivedAt,
      createdOn: sql<string>`(${e.createdAt} at time zone 'Europe/Paris')::date::text`,
    })
    .from(e)
  return {
    active: new Map(
      names.filter((n) => n.archivedAt === null).map((n) => [n.id, n.name]),
    ),
    createdOn: new Map(names.map((n) => [n.id, n.createdOn])),
  }
}

/**
 * Active envelopes holding money on an account, most first; with `since`,
 * only those that existed on that day (ADR 0008 §7).
 */
function holdersFinder(
  held: Holdings,
  { active, createdOn }: Awaited<ReturnType<typeof envelopeNames>>,
) {
  return (accountId: string, since?: string): Holder[] =>
    [...active]
      .filter(([envelopeId]) => !since || createdOn.get(envelopeId)! <= since)
      .map(([envelopeId, name]) => ({
        envelopeId,
        name,
        amountCents: held.get(key(envelopeId, accountId)) ?? 0,
      }))
      .filter((h) => h.amountCents > 0)
      .sort((a, b) => b.amountCents - a.amountCents)
}

/** Each account's key, active envelopes only. */
async function activeKeys(executor: Executor, active: Map<string, string>) {
  const keys = await executor.select().from(envelopeSplitKeysTable)
  const keyOf = new Map<string, { envelopeId: string; basisPoints: number }[]>()
  for (const k of keys) {
    if (!active.has(k.envelopeId)) continue
    const list = keyOf.get(k.accountId) ?? []
    list.push({ envelopeId: k.envelopeId, basisPoints: k.basisPoints })
    keyOf.set(k.accountId, list)
  }
  return keyOf
}

const toTransaction = (row: OfferRow) => ({
  transactionId: row.transactionId,
  accountId: row.accountId!,
  bookingDate: row.bookingDate,
  amountCents: row.amountCents,
  label: row.label,
  categoryId: row.categoryId,
  counterpartAccountId: row.counterpartAccountId,
})

function expenseOffers(
  rows: (OfferRow & { envelopeId: string })[],
  holdersOn: ReturnType<typeof holdersFinder>,
): EnvelopeOfferDto[] {
  const byExpense = new Map<string, EnvelopeOfferDto>()
  for (const row of rows) {
    const holder = holdersOn(row.accountId!, row.bookingDate).find(
      (h) => h.envelopeId === row.envelopeId,
    )
    if (!holder) continue
    const offer = byExpense.get(row.transactionId) ?? {
      transaction: toTransaction(row),
      envelopes: [],
    }
    offer.envelopes.push(holder)
    byExpense.set(row.transactionId, offer)
  }
  return [...byExpense.values()].slice(0, OFFERS_LIMIT)
}

/**
 * What waits for the owner (ADR 0008 §7): savings to split by a key,
 * transfers out of an account where envelopes hold money towards a
 * checking account (#430), expenses in an envelope's categories. Nothing
 * is attached without him. `toleranceDays` matches a transfer's two sides.
 */
export async function envelopeOffers(
  executor: Executor,
  toleranceDays: number,
): Promise<EnvelopeOffersDto> {
  const [held, names] = await Promise.all([
    holdings(executor),
    envelopeNames(executor),
  ])
  const [keyOf, savings, transfers, expenses] = await Promise.all([
    activeKeys(executor, names.active),
    savingRows(executor, toleranceDays),
    transferRows(executor),
    expenseRows(executor),
  ])
  const holdersOn = holdersFinder(held, names)
  return {
    savings: savings.flatMap((row) => {
      const shares = splitByKey(
        row.amountCents,
        keyOf.get(row.accountId!) ?? [],
      )
      if (shares.length === 0) return []
      const envelopes = shares.map((share) => ({
        envelopeId: share.envelopeId,
        name: names.active.get(share.envelopeId)!,
        amountCents: share.amountCents,
      }))
      return [{ transaction: toTransaction(row), envelopes }]
    }),
    transfers: transfers.flatMap((row) => {
      const holders = holdersOn(row.accountId!, row.bookingDate)
      return holders.length === 0
        ? []
        : [{ transaction: toTransaction(row), envelopes: holders }]
    }),
    expenses: expenseOffers(expenses, holdersOn),
  }
}
