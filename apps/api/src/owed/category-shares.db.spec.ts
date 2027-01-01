import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { and, eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AfterFilingHooks } from '#/common/hooks/after-filing'
import { normalizeLabel } from '#/common/labels/label'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorySharesTable,
  contactsTable,
  fuelShareCategoriesTable,
  fuelSharesTable,
  importsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { CategoriesService } from '#/categories/categories.service'
import { ManualTransactionsService } from '#/transactions/manual-transactions.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { RecurringService } from '#/recurring/recurring.service'
import { applyCategoryShares } from './category-shares'
import { CategorySharesService } from './category-shares.service'
import { LinkedService } from './linked/linked.service'
import { OwedService } from './owed.service'

/**
 * A category shared with someone (#1879, « 60-40 sur toutes les courses »).
 * Against the migrated test database, each test rolled back. Synthetic
 * names, labels and amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-10-20T11:00:00Z')
const FROM = '2026-10-01'

interface Fixture {
  tx: Tx
  owed: OwedService
  shares: CategorySharesService
  transactions: TransactionsService
  manual: ManualTransactionsService
  categories: CategoriesService
  recurring: RecurringService
  accountId: string
  groceries: string
  leisure: string
  salary: string
  /** A bank row, as an import writes it. */
  row: (
    date: string,
    amountCents: number,
    extra?: Partial<typeof transactionsTable.$inferInsert>,
  ) => Promise<string>
  /** What each person owes on an expense, by name. */
  owes: (transactionId: string) => Promise<[string, number][]>
  person: (
    name: string,
    values?: Partial<typeof contactsTable.$inferInsert>,
  ) => Promise<string>
  /** Runs the deferred checks now, as a commit would. */
  commit: () => Promise<unknown>
}

describe.skipIf(!process.env.DATABASE_URL)('Shared categories (#1879)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function withFixture(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const [account] = await tx
          .insert(accountsTable)
          .values({ name: 'Shared categories checking', type: 'checking' })
          .returning()
        const [bankImport] = await tx
          .insert(importsTable)
          .values({
            accountId: account.id,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'fixture-1879',
            committedAt: new Date('2026-10-20T09:00:00Z'),
          })
          .returning()
        const [groceries, leisure, salary] = await tx
          .insert(categoriesTable)
          .values([
            { slug: 'cs_groceries', name: 'Courses 1879', kind: 'expense' },
            { slug: 'cs_leisure', name: 'Loisirs 1879', kind: 'expense' },
            { slug: 'cs_salary', name: 'Salaire 1879', kind: 'income' },
          ])
          .returning()
        const database = { db: tx } as never
        // As `OwedModule` does.
        const filed = new AfterFilingHooks()
        filed.add((filing) => applyCategoryShares(filing as Tx))
        const transactions = new TransactionsService(database, undefined, filed)
        const recurring = new RecurringService(database)
        await fn({
          tx,
          transactions,
          recurring,
          manual: new ManualTransactionsService(database, transactions, filed),
          categories: new CategoriesService(database, filed),
          owed: new OwedService(database, recurring),
          shares: new CategorySharesService(
            database,
            new LinkedService(database),
          ),
          accountId: account.id,
          groceries: groceries.id,
          leisure: leisure.id,
          salary: salary.id,
          row: async (date, amountCents, extra = {}) => {
            const [inserted] = await tx
              .insert(transactionsTable)
              .values({
                accountId: account.id,
                importId: bankImport.id,
                bookingDate: date,
                amountCents,
                rawLabel: 'CARTE SUPERMARCHE FICTIF',
                kind: 'expense',
                categoryId: groceries.id,
                dedupeHash: randomUUID().replace(/-/g, ''),
                ...extra,
              })
              .returning({ id: transactionsTable.id })
            return inserted.id
          },
          owes: async (transactionId) => {
            const rows = await tx
              .select({
                name: contactsTable.name,
                cents: receivablesTable.amountCents,
              })
              .from(receivablesTable)
              .innerJoin(
                contactsTable,
                eq(contactsTable.id, receivablesTable.contactId),
              )
              .where(eq(receivablesTable.transactionId, transactionId))
            return rows
              .map((r): [string, number] => [r.name, r.cents])
              .sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1])
          },
          person: async (name, values = {}) => {
            const [contact] = await tx
              .insert(contactsTable)
              .values({ name, ...values })
              .returning()
            return contact.id
          },
          commit: async () => {
            await tx.execute(sql`set constraints all immediate`)
            await tx.execute(sql`set constraints all deferred`)
          },
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** The database refuses `write`, naming the rule. */
  async function refused(
    f: Fixture,
    constraint: string,
    write: (tx: Tx) => Promise<unknown>,
  ) {
    const failure = await f.tx
      .transaction(async (inner) => {
        await write(inner as Tx)
        await inner.execute(sql`set constraints all immediate`)
      })
      .then(
        () => null,
        (error: unknown) => error as { cause?: { constraint_name?: string } },
      )
    expect(failure?.cause?.constraint_name).toBe(constraint)
  }

  it('shares the expenses of a category from its first month on, at 60-40', async () => {
    await withFixture(async (f) => {
      const before = await f.row('2026-09-30', -5_000)
      const within = await f.row('2026-10-03', -5_000)
      const other = await f.row('2026-10-04', -5_000, { categoryId: f.leisure })
      const refund = await f.row('2026-10-05', 1_000)
      const [shared] = await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 4_000 }] },
        NOW,
      )
      await f.commit()
      expect(shared).toMatchObject({
        category: { id: f.groceries, name: 'Courses 1879' },
        parts: [
          { contactName: 'Maëlle', bps: 4_000, from: FROM },
        ],
        ownBps: 6_000,
      })
      expect(await f.owes(within)).toEqual([['Maëlle', 2_000]])
      for (const id of [before, other, refund]) {
        expect(await f.owes(id)).toEqual([])
      }

      // The next import: only what is new, and only once.
      const next = await f.row('2026-10-18', -999)
      expect(await applyCategoryShares(f.tx)).toBe(1)
      expect(await applyCategoryShares(f.tx)).toBe(0)
      expect(await f.owes(next)).toEqual([['Maëlle', 400]])
      // Statistics count the owner's part only.
      const { expenseCents } = await f.transactions.summary({
        month: '2026-10',
      })
      expect(expenseCents).toBe(-(3_000 + 599 + 5_000 - 1_000))
    })
  })

  it('changes a part for the expenses to come only', async () => {
    await withFixture(async (f) => {
      const contactId = await f.person('Maëlle')
      const share = (bps: number) =>
        f.shares.share(f.groceries, { parts: [{ contactId, bps }] }, NOW)
      const first = await f.row('2026-10-03', -1_001)
      await share(5_000)
      const [half] = await f.owes(first)
      await share(4_000)
      const second = await f.row('2026-10-04', -1_000)
      await applyCategoryShares(f.tx)
      expect(await f.shares.list()).toMatchObject([
        { parts: [{ bps: 4_000 }], ownBps: 6_000 },
      ])
      expect(await f.owes(first)).toEqual([half])
      expect(await f.owes(second)).toEqual([['Maëlle', 400]])
      await f.commit()
    })
  })

  it('starts a new share at the part last set with that person', async () => {
    await withFixture(async (f) => {
      const contactId = await f.person('Maëlle')
      const other = await f.person('Noé')
      const startOf = async (id: string) =>
        (await f.owed.listContacts()).find((one) => one.id === id)!
          .usualShareBps
      const at = (categoryId: string, day: string) =>
        f.tx
          .update(categorySharesTable)
          .set({ updatedAt: new Date(`${day}T10:00:00Z`) })
          .where(eq(categorySharesTable.categoryId, categoryId))
      expect(await startOf(contactId)).toBe(5_000)
      await f.shares.share(
        f.groceries,
        { parts: [{ contactId, bps: 4_000 }] },
        NOW,
      )
      expect(await startOf(contactId)).toBe(4_000)
      await f.shares.share(
        f.leisure,
        { parts: [{ contactId, bps: 3_000 }] },
        NOW,
      )
      await at(f.leisure, '2026-10-02')
      expect(await startOf(contactId)).toBe(4_000)
      await at(f.groceries, '2026-10-01')
      expect(await startOf(contactId)).toBe(3_000)
      expect(await startOf(other)).toBe(5_000)
    })
  })

  it('never shares more than the expense between several people', async () => {
    await withFixture(async (f) => {
      const id = await f.row('2026-10-03', -101)
      await f.shares.share(
        f.groceries,
        {
          parts: [
            { contactName: 'Maëlle', bps: 5_000 },
            { contactName: 'Noé', bps: 5_000 },
          ],
        },
        NOW,
      )
      await f.commit()
      const owed = await f.owes(id)
      expect(owed).toHaveLength(2)
      expect(owed.reduce((sum, [, cents]) => sum + cents, 0)).toBe(101)

      // Noé leaves: what is shared already stays, the next is Maëlle's only.
      await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 5_000 }] },
        NOW,
      )
      const next = await f.row('2026-10-04', -200)
      await applyCategoryShares(f.tx)
      await f.commit()
      expect(await f.owes(id)).toEqual(owed)
      expect(await f.owes(next)).toEqual([['Maëlle', 100]])

      // Nobody left: nothing is shared any more.
      expect(await f.shares.share(f.groceries, { parts: [] }, NOW)).toEqual([])
      const last = await f.row('2026-10-05', -200)
      await applyCategoryShares(f.tx)
      expect(await f.owes(last)).toEqual([])
      expect(await f.owes(id)).toEqual(owed)
    })
  })

  it('refuses what cannot be shared, before the database does', async () => {
    await withFixture(async (f) => {
      const archived = await f.person('Ancien', { archivedAt: new Date() })
      const share = (
        categoryId: string,
        parts: Parameters<CategorySharesService['share']>[1]['parts'],
      ) => f.shares.share(categoryId, { parts }, NOW)
      await expect(
        share(f.salary, [{ contactName: 'Maëlle', bps: 5_000 }]),
      ).rejects.toMatchObject({ status: 400 })
      await expect(
        share(f.groceries, [
          { contactName: 'Maëlle', bps: 6_000 },
          { contactName: 'Noé', bps: 6_000 },
        ]),
      ).rejects.toMatchObject({ status: 400 })
      await expect(
        share(f.groceries, [
          { contactName: 'Maëlle', bps: 4_000 },
          { contactName: 'maëlle', bps: 4_000 },
        ]),
      ).rejects.toMatchObject({ status: 400 })
      await expect(
        share(f.groceries, [{ contactId: archived, bps: 5_000 }]),
      ).rejects.toMatchObject({ status: expect.any(Number) as number })

      const contactId = await f.person('Noé')
      await share(f.groceries, [{ contactId, bps: 4_000 }])
      await expect(f.owed.deleteContact(contactId)).rejects.toMatchObject({
        status: 409,
      })
    })
  })

  it('follows its expense: another category, another amount, a split', async () => {
    await withFixture(async (f) => {
      const id = await f.row('2026-10-03', -5_000)
      await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 4_000 }] },
        NOW,
      )
      await f.transactions.update(id, { categoryId: f.leisure })
      expect(await f.owes(id)).toEqual([])
      await f.transactions.update(id, { categoryId: f.groceries })
      expect(await f.owes(id)).toEqual([['Maëlle', 2_000]])

      await f.transactions.split(id, [
        { amountCents: -3_000, categoryId: f.groceries },
        { amountCents: -2_000, categoryId: f.leisure },
      ])
      expect(await f.owes(id)).toEqual([['Maëlle', 1_200]])
      await f.commit()
      await f.transactions.unsplit(id)
      await f.commit()

      // Typed by hand: shared at once, and its amount can still change.
      const typed = await f.manual.create(
        {
          accountId: f.accountId,
          bookingDate: '2026-10-10',
          amountCents: 1_000,
          label: 'Marché fictif',
          categoryId: f.groceries,
        },
        NOW,
      )
      expect(await f.owes(typed.id)).toEqual([['Maëlle', 400]])
      await f.manual.update(typed.id, { amountCents: 2_000 }, NOW)
      expect(await f.owes(typed.id)).toEqual([['Maëlle', 800]])
      await f.commit()
    })
  })

  it('leaves alone what the owner decided himself, « Juste pour moi » included', async () => {
    await withFixture(async (f) => {
      const mine = await f.row('2026-10-03', -5_000)
      const own = await f.row('2026-10-04', -5_000)
      await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 4_000 }] },
        NOW,
      )
      const kept = await f.transactions.update(mine, { justForMe: true })
      expect(kept).toMatchObject({ justForMe: true, shares: [] })
      await f.owed.replaceShares(own, {
        shares: [{ contactName: 'Maëlle', amountCents: 1_500 }],
      })
      await applyCategoryShares(f.tx)
      await f.commit()
      expect(await f.owes(mine)).toEqual([])
      expect(await f.owes(own)).toEqual([['Maëlle', 1_500]])
      expect(await f.transactions.findOne(own)).toMatchObject({
        justForMe: false,
      })

      // A share taken off by hand does not come back.
      await f.owed.replaceShares(own, { shares: [] })
      await applyCategoryShares(f.tx)
      expect(await f.owes(own)).toEqual([])

      // « Juste pour moi » taken back: shared again.
      await f.transactions.update(mine, { justForMe: false })
      expect(await f.owes(mine)).toEqual([['Maëlle', 2_000]])
      await f.commit()
    })
  })

  it('shares a subscription of the category, unless it says otherwise', async () => {
    await withFixture(async (f) => {
      const item = (
        name: string,
        values: Partial<typeof recurringItemsTable.$inferInsert>,
      ) =>
        f.tx.insert(recurringItemsTable).values({
          accountId: f.accountId,
          merchantKey: normalizeLabel(name, -1_000).merchantKey!,
          name,
          direction: 'debit',
          cadence: 'monthly',
          status: 'confirmed',
          isFixedCost: true,
          amountType: 'fixed',
          confidence: 1,
          lastSeenDate: '2026-10-05',
          nextExpectedDate: '2026-11-05',
          typicalAmountCents: 1_000,
          categoryId: f.groceries,
          ...values,
        })
      await item('Box fictive', { justForMe: false })
      await item('Panier fictif', { justForMe: true })
      const box = await f.row('2026-10-03', -1_000, { rawLabel: 'BOX FICTIVE' })
      const basket = await f.row('2026-10-04', -1_000, {
        rawLabel: 'PANIER FICTIF',
      })
      await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 4_000 }] },
        NOW,
      )
      await f.commit()
      expect(await f.owes(box)).toEqual([['Maëlle', 400]])
      expect(await f.owes(basket)).toEqual([])
      const items = await f.recurring.list(undefined, '2026-10-20')
      expect(items.find((i) => i.name === 'Box fictive')).toMatchObject({
        categoryParts: [{ contactName: 'Maëlle' }],
      })
      expect(items.find((i) => i.name === 'Panier fictif')).toMatchObject({
        justForMe: true,
        categoryParts: [],
      })
    })
  })

  it('keeps a share once something was repaid or let go on it', async () => {
    await withFixture(async (f) => {
      const id = await f.row('2026-10-03', -5_000)
      await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 4_000 }] },
        NOW,
      )
      const [receivable] = await f.tx
        .select({ id: receivablesTable.id })
        .from(receivablesTable)
        .where(eq(receivablesTable.transactionId, id))
      await f.owed.forgive(receivable.id, { amountCents: 500 }, NOW)
      await f.tx
        .update(transactionsTable)
        .set({ categoryId: f.leisure })
        .where(eq(transactionsTable.id, id))
      expect(await f.owes(id)).toEqual([['Maëlle', 2_000]])
      await f.commit()
    })
  })

  it('keeps the shares made when the category is merged into another', async () => {
    await withFixture(async (f) => {
      const id = await f.row('2026-10-03', -5_000)
      await f.shares.share(
        f.groceries,
        { parts: [{ contactName: 'Maëlle', bps: 4_000 }] },
        NOW,
      )
      await f.categories.remove(f.groceries, f.leisure)
      await f.commit()
      expect(await f.shares.list()).toEqual([])
      expect(await f.owes(id)).toEqual([['Maëlle', 2_000]])
    })
  })

  it('is kept by the database too', async () => {
    await withFixture(async (f) => {
      const contactId = await f.person('Maëlle')
      const other = await f.person('Noé')
      const archived = await f.person('Ancien', { archivedAt: new Date() })
      const values = {
        categoryId: f.groceries,
        contactId,
        bps: 5_000,
        startsOn: FROM,
      }
      const insert =
        (extra: Partial<typeof categorySharesTable.$inferInsert>) => (tx: Tx) =>
          tx.insert(categorySharesTable).values({ ...values, ...extra })
      await refused(f, 'category_shares_bps_range', insert({ bps: 0 }))
      await refused(
        f,
        'category_shares_starts_on_month',
        insert({ startsOn: '2026-10-02' }),
      )
      await refused(
        f,
        'category_shares_expense',
        insert({ categoryId: f.salary }),
      )
      await refused(
        f,
        'category_shares_contact_open',
        insert({ contactId: archived }),
      )
      await refused(f, 'category_shares_within_whole', async (tx) => {
        await insert({ bps: 6_000 })(tx)
        await insert({ contactId: other, bps: 6_000 })(tx)
      })

      const id = await f.row('2026-10-03', -5_000)
      await f.shares.share(
        f.groceries,
        { parts: [{ contactId, bps: 5_000 }] },
        NOW,
      )
      await refused(f, 'category_shares_category_contact_unique', insert({}))
      await refused(f, 'transactions_sharing_by_hand_kept', (tx) =>
        tx
          .update(transactionsTable)
          .set({ sharingByHand: true })
          .where(eq(transactionsTable.id, id)),
      )
      await refused(f, 'receivables_category_share_origin', (tx) =>
        tx
          .update(receivablesTable)
          .set({ origin: 'manual' })
          .where(eq(receivablesTable.transactionId, id)),
      )
      await refused(f, 'recurring_items_just_for_me_not_shared', (tx) =>
        tx.insert(recurringItemsTable).values({
          accountId: f.accountId,
          merchantKey: 'BOX FICTIVE',
          name: 'Box fictive',
          direction: 'debit',
          cadence: 'monthly',
          status: 'confirmed',
          isFixedCost: true,
          amountType: 'fixed',
          confidence: 1,
          lastSeenDate: '2026-10-05',
          nextExpectedDate: '2026-11-05',
          typicalAmountCents: 1_000,
          justForMe: true,
          shareContactId: contactId,
          shareBps: 5_000,
          shareFrom: FROM,
        }),
      )
      const [pot] = await f.tx
        .insert(fuelSharesTable)
        .values({ contactId: other, startsOn: FROM })
        .returning()
      await refused(f, 'fuel_share_categories_not_shared', (tx) =>
        tx
          .insert(fuelShareCategoriesTable)
          .values({ shareId: pot.id, categoryId: f.groceries }),
      )
      await f.tx
        .insert(fuelShareCategoriesTable)
        .values({ shareId: pot.id, categoryId: f.leisure })
      await refused(
        f,
        'category_shares_not_fuel',
        insert({ categoryId: f.leisure }),
      )

      // Archived, or no longer an expense category: it stops by itself.
      await f.tx
        .update(contactsTable)
        .set({ archivedAt: new Date() })
        .where(and(eq(contactsTable.id, contactId)))
      expect(await f.shares.list()).toEqual([])
      expect(await f.owes(id)).toEqual([['Maëlle', 2_500]])
    })
  })
})
