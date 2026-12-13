import { randomBytes } from 'node:crypto'
import { desc, isNotNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addMonths, parisToday } from '#/common/calendar'
import { setOwner } from '#/database/owner-scope'
import type * as schema from '#/database/schema'
import {
  assistantActionsTable,
  categorizationRulesTable,
  importsTable,
  personalAccessTokensTable,
  transactionsTable,
} from '#/database/schema'

type DemoDb = PostgresJsDatabase<typeof schema>
type Entry = Omit<typeof assistantActionsTable.$inferInsert, 'tokenId'>

/** `day` at `time` Paris time (winter, UTC+1: close enough for a demo). */
function at(day: string, time: string, daysBefore = 0): Date {
  const date = new Date(`${day}T${time}:00+01:00`)
  date.setUTCDate(date.getUTCDate() - daysBefore)
  return date
}

/** The owner's real rows the entries name: transactions, a rule, an import. */
async function touchedRows(db: DemoDb) {
  const transactions = await db
    .select({ id: transactionsTable.id })
    .from(transactionsTable)
    .where(isNotNull(transactionsTable.categoryId))
    .orderBy(desc(transactionsTable.bookingDate))
    .limit(12)
  const [rule] = await db
    .select({ id: categorizationRulesTable.id })
    .from(categorizationRulesTable)
    .limit(1)
  const [lastImport] = await db
    .select({ id: importsTable.id, inserted: importsTable.insertedCount })
    .from(importsTable)
    .where(isNotNull(importsTable.committedAt))
    .orderBy(desc(importsTable.committedAt))
    .limit(1)
  return { transactions, rule, lastImport }
}

/** A few days of the journal, newest first. */
async function entries(db: DemoDb, today: string): Promise<Entry[]> {
  const { transactions, rule, lastImport } = await touchedRows(db)
  return [
    {
      subject: 'transactions',
      verb: 'changed',
      rowCount: transactions.length,
      rowIds: transactions.map((row) => row.id),
      createdAt: at(today, '08:12'),
    },
    ...(rule
      ? [
          {
            subject: 'rules',
            verb: 'added',
            rowCount: 1,
            rowIds: [rule.id],
            createdAt: at(today, '08:13'),
          } satisfies Entry,
        ]
      : []),
    ...(lastImport
      ? [
          {
            subject: 'imports',
            verb: 'committed',
            rowCount: lastImport.inserted,
            rowIds: [lastImport.id],
            createdAt: at(today, '21:40', 1),
          } satisfies Entry,
        ]
      : []),
    {
      subject: 'months',
      verb: 'closed',
      rowCount: 1,
      month: addMonths(`${today.slice(0, 7)}-01`, -1),
      createdAt: at(today, '18:05', 3),
    },
    {
      subject: 'subscriptions',
      verb: 'confirmed',
      rowCount: 3,
      createdAt: at(today, '18:02', 3),
    },
  ]
}

/**
 * « Claude sur Mac » and what it wrote (#1058): a key nobody holds (a
 * random hash) and a few days of the assistants' journal on the demo
 * owner's real rows, for the Assistants page.
 */
export async function seedAssistantJournal(
  db: DemoDb,
  userId: string,
  today = parisToday(),
): Promise<void> {
  await setOwner(db, userId)
  const [key] = await db
    .insert(personalAccessTokensTable)
    .values({
      userId,
      name: 'Claude sur Mac',
      tokenHash: randomBytes(32).toString('hex'),
      tokenPrefix: 'fin_pat_demo',
      scope: 'write',
      lastUsedAt: at(today, '08:14'),
      createdAt: at(today, '19:02', 20),
    })
    .returning({ id: personalAccessTokensTable.id })
  const rows = await entries(db, today)
  await db
    .insert(assistantActionsTable)
    .values(
      rows.map((row) => ({
        ...row,
        tokenId: key!.id,
        updatedAt: row.createdAt,
      })),
    )
}
