import '#/load-env'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { bankRows } from './testing/bank-rows'
import { TransactionsService } from './transactions.service'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
const ROLLBACK = Symbol('rollback')

/** The labels of the rows below; synthetic amounts and names. */
const ROWS = {
  spending: 'CB PHARMACIE TEST',
  refund: 'VIR CAISSE TEST',
  salary: 'VIR EMPLOYEUR TEST',
  moved: 'VIR LIVRET TEST',
  older: 'VIR AVOIR TEST',
  repaid: 'VIR ALEX TEST',
  shared: 'CB RESTAURANT TEST',
  split: 'VIR MIXTE TEST',
} as const

/**
 * « Remboursements » (#1834): a refund is money in that gives back something
 * paid, wherever it is filed; never a category of its own.
 */
describe.skipIf(!process.env.DATABASE_URL)('refund filter (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(() => client.end())

  async function insertRows(tx: Tx) {
    const [{ id: accountId }] = await tx
      .insert(accountsTable)
      .values({ name: 'Refund checking', type: 'checking' })
      .returning()
    const [health, salary, internal, older] = await tx
      .insert(categoriesTable)
      .values([
        { slug: 'refund_health', name: 'Santé', kind: 'expense' },
        { slug: 'refund_salary', name: 'Salaire', kind: 'income' },
        { slug: 'refund_internal', name: 'Interne', kind: 'transfer' },
        // What an account made before #1834 keeps.
        { slug: 'refunds', name: 'Remboursements', kind: 'income' },
      ])
      .returning()
    const row = (
      rawLabel: string,
      amountCents: number,
      { id: categoryId, kind }: typeof health,
    ) => ({
      accountId,
      bookingDate: '2026-10-10',
      amountCents,
      rawLabel,
      kind,
      categoryId,
      dedupeHash: `refund-${rawLabel}`,
    })
    const inserted = await tx
      .insert(transactionsTable)
      .values(
        await bankRows(tx, [
          row(ROWS.spending, -5_000, health),
          row(ROWS.refund, 3_000, health),
          row(ROWS.salary, 200_000, salary),
          row(ROWS.moved, 10_000, internal),
          row(ROWS.older, 1_000, older),
          row(ROWS.repaid, 2_000, salary),
          row(ROWS.shared, -4_000, health),
          row(ROWS.split, 9_000, salary),
        ]),
      )
      .returning({
        id: transactionsTable.id,
        rawLabel: transactionsTable.rawLabel,
      })
    const idOf = (label: string) =>
      inserted.find(({ rawLabel }) => rawLabel === label)!.id
    await tx.insert(transactionSplitsTable).values(
      [
        { categoryId: salary.id, amountCents: 8_500 },
        { categoryId: health.id, amountCents: 500 },
      ].map((part, position) => ({
        ...part,
        position,
        transactionId: idOf(ROWS.split),
      })),
    )
    const [{ id: contactId }] = await tx
      .insert(contactsTable)
      .values({ name: 'Alex Test' })
      .returning()
    const [{ id: receivableId }] = await tx
      .insert(receivablesTable)
      .values({
        direction: 'owed_to_me',
        transactionId: idOf(ROWS.shared),
        contactId,
        amountCents: 2_000,
      })
      .returning()
    await tx.insert(receivablePaymentsTable).values({
      receivableId,
      transactionId: idOf(ROWS.repaid),
      amountCents: 2_000,
      paidOn: '2026-10-10',
    })
  }

  async function withRows(
    check: (transactions: TransactionsService) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        await insertRows(tx)
        await check(new TransactionsService({ db: tx } as never))
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  const labels = async (transactions: TransactionsService, refund?: boolean) =>
    (await transactions.list({ refund, limit: 50 })).items
      .map(({ rawLabel }) => rawLabel)
      .sort()

  it('lists what gives money back, whatever it is filed in', async () => {
    await withRows(async (transactions) => {
      expect(await labels(transactions, true)).toEqual(
        [ROWS.refund, ROWS.older, ROWS.repaid, ROWS.split].sort(),
      )
    })
  })

  it('leaves them out when asked for the rest', async () => {
    await withRows(async (transactions) => {
      expect(await labels(transactions, false)).toEqual(
        [ROWS.spending, ROWS.salary, ROWS.moved, ROWS.shared].sort(),
      )
      expect(await labels(transactions)).toHaveLength(8)
    })
  })

  it('sums the refunded part of a split, and no repayment of a share', async () => {
    await withRows(async (transactions) => {
      expect(await transactions.summary({ refund: true })).toMatchObject({
        count: 4,
        // The older category, still an income.
        incomeCents: 1_000,
        // The refund and the split's part: money back on expenses.
        expenseCents: 3_500,
      })
    })
  })
})
