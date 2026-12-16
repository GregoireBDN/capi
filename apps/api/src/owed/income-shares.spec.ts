import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  importsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { normalizeLabel } from '#/common/labels/label'
import { RecurringService } from '#/recurring/recurring.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { OwedService } from './owed.service'
import { applyRecurringShares } from './recurring-shares'

/**
 * Sharing an income with a contact (#950, « Partager ce revenu »): the
 * housing benefit lands on the owner's account but half of it is his
 * partner's. Her part is what he owes her (`i_owe`), his income counts only
 * his part, and « Toujours compenser » settles it against what she owes him.
 * Against the migrated test database, each test rolled back. Synthetic
 * names, labels and amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-10-31T11:00:00Z')
const AID_LABEL = 'VIR CAF FICTIVE ALLOCATION LOGEMENT'
const RENT_LABEL = 'PRLV SEPA AGENCE FICTIVE LOYER'

interface Fixture {
  tx: Tx
  owed: OwedService
  transactions: TransactionsService
  recurring: RecurringService
  accountId: string
  aid: string
  housing: string
  row: (
    date: string,
    amountCents: number,
    label: string,
    categoryId: string,
    extra?: Partial<typeof transactionsTable.$inferInsert>,
  ) => Promise<string>
  stats: (
    month?: string,
  ) => Promise<{ incomeCents: number; expenseCents: number }>
  /** Runs the deferred checks now, as a commit would. */
  commit: () => Promise<unknown>
}

describe.skipIf(!process.env.DATABASE_URL)('Income shares (#950)', () => {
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
          .values({ name: 'Income shares checking', type: 'checking' })
          .returning()
        const [bankImport] = await tx
          .insert(importsTable)
          .values({
            accountId: account.id,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'fixture-950',
            committedAt: new Date('2026-10-31T09:00:00Z'),
          })
          .returning()
        const [aid, housing] = await tx
          .insert(categoriesTable)
          .values([
            { slug: 'is_aid', name: 'Aides', kind: 'income' },
            { slug: 'is_housing', name: 'Logement', kind: 'expense' },
          ])
          .returning()
        const database = { db: tx } as never
        const transactions = new TransactionsService(database)
        const recurring = new RecurringService(database)
        const owed = new OwedService(database, recurring)
        await fn({
          tx,
          owed,
          transactions,
          recurring,
          accountId: account.id,
          aid: aid.id,
          housing: housing.id,
          row: async (date, amountCents, label, categoryId, extra = {}) => {
            const [category] = await tx
              .select({ kind: categoriesTable.kind })
              .from(categoriesTable)
              .where(eq(categoriesTable.id, categoryId))
            const [inserted] = await tx
              .insert(transactionsTable)
              .values({
                accountId: account.id,
                importId: bankImport.id,
                bookingDate: date,
                amountCents,
                rawLabel: label,
                kind: category.kind,
                categoryId,
                dedupeHash: randomUUID().replace(/-/g, ''),
                ...extra,
              })
              .returning({ id: transactionsTable.id })
            return inserted.id
          },
          stats: (month = '2026-10') => transactions.summary({ month }),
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

  it('counts only the owner’s half of a shared income, his repayment as neither, and a part let go back in', async () => {
    await withFixture(async (f) => {
      const benefit = await f.row('2026-10-05', 37_300, AID_LABEL, f.aid)
      await f.owed.replaceShares(benefit, {
        shares: [{ contactName: 'Maëlle', amountCents: 18_650 }],
      })
      const shared = await f.transactions.findOne(benefit)
      await f.commit()
      expect(shared.shares).toMatchObject([
        { direction: 'i_owe', contactName: 'Maëlle', amountCents: 18_650 },
      ])
      expect((await f.stats()).incomeCents).toBe(18_650)

      const summary = await f.owed.summary(NOW)
      expect(summary.iOwe.totalCents).toBe(18_650)
      const contactId = summary.iOwe.contacts[0].contactId
      const page = await f.owed.contactOwed(contactId, NOW)
      expect(page.iOwe.open).toMatchObject([
        { income: true, amountCents: 18_650, expenseCents: 37_300 },
      ])

      // He pays her part by transfer: neither income nor spending.
      const transfer = await f.row(
        '2026-10-20',
        -10_000,
        'VIR MAELLE FICTIVE',
        f.housing,
      )
      await f.owed.linkRepayment(
        {
          transactionId: transfer,
          items: [{ receivableId: page.iOwe.open[0].id, amountCents: 10_000 }],
        },
        NOW,
      )
      expect(await f.stats()).toMatchObject({
        incomeCents: 18_650,
        expenseCents: 0,
      })

      // She lets the rest go: it is his income again.
      await f.owed.forgive(page.iOwe.open[0].id, {}, NOW)
      expect((await f.stats()).incomeCents).toBe(27_300)

      // A share removed with nothing settled leaves the income whole.
      const other = await f.row('2026-10-06', 10_000, AID_LABEL, f.aid)
      await f.owed.replaceShares(other, {
        shares: [{ contactId, amountCents: 5_000 }],
      })
      const item = (await f.owed.contactOwed(contactId, NOW)).iOwe.open[0]
      await f.owed.deleteReceivable(item.id)
      const [still] = await f.tx
        .select({ id: transactionsTable.id })
        .from(transactionsTable)
        .where(eq(transactionsTable.id, other))
      expect(still).toBeDefined()
    })
  })

  it('refuses shares above the income, and an income shared turning into an expense', async () => {
    await withFixture(async (f) => {
      const benefit = await f.row('2026-10-05', 37_300, AID_LABEL, f.aid)
      await expect(
        f.owed.replaceShares(benefit, {
          shares: [{ contactName: 'Maëlle', amountCents: 40_000 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException)
      await f.owed.replaceShares(benefit, {
        shares: [{ contactName: 'Maëlle', amountCents: 18_650 }],
      })
      await expect(
        f.transactions.update(benefit, { categoryId: f.housing }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })

  it('offsets her part of the benefit against her half of the rent with « Toujours compenser »', async () => {
    await withFixture(async (f) => {
      const rent = await f.row('2026-10-01', -90_000, RENT_LABEL, f.housing)
      await f.owed.replaceShares(rent, {
        shares: [{ contactName: 'Maëlle', amountCents: 45_000 }],
      })
      const [contact] = await f.owed.listContacts()
      await f.owed.updateContact(contact.id, { alwaysOffset: true })

      const benefit = await f.row('2026-10-05', 37_300, AID_LABEL, f.aid)
      await f.owed.replaceShares(benefit, {
        shares: [{ contactId: contact.id, amountCents: 18_650 }],
      })
      await f.commit()
      const page = await f.owed.contactOwed(contact.id, NOW)
      expect(page.contact).toMatchObject({
        owedToMeCents: 26_350,
        iOweCents: 0,
      })
      expect(page.offsets).toMatchObject([
        { amountCents: 18_650, automatic: true },
      ])
      // An offset moves no statistic: 450 € rent and 186,50 € of income.
      expect(await f.stats()).toMatchObject({
        incomeCents: 18_650,
        expenseCents: -45_000,
      })
    })
  })

  it('shares each benefit of a recurring credit and offsets it at once', async () => {
    await withFixture(async (f) => {
      const rent = await f.row('2026-10-01', -90_000, RENT_LABEL, f.housing)
      await f.owed.replaceShares(rent, {
        shares: [{ contactName: 'Maëlle', amountCents: 45_000 }],
      })
      const [contact] = await f.owed.listContacts()
      await f.owed.updateContact(contact.id, { alwaysOffset: true })

      const { merchantKey } = normalizeLabel(AID_LABEL, 37_300)
      const [item] = await f.tx
        .insert(recurringItemsTable)
        .values({
          accountId: f.accountId,
          merchantKey: merchantKey!,
          direction: 'credit',
          name: 'APL',
          status: 'confirmed',
          isFixedCost: false,
          cadence: 'monthly',
          amountType: 'fixed',
          typicalAmountCents: 37_300,
          confidence: 1,
          lastSeenDate: '2026-10-05',
          nextExpectedDate: '2026-11-05',
        })
        .returning()
      const september = await f.row('2026-09-05', 37_300, AID_LABEL, f.aid)
      const october = await f.row('2026-10-05', 37_300, AID_LABEL, f.aid)

      await f.owed.setRecurringShare(
        item.id,
        { contactId: contact.id, bps: 5_000, from: '2026-10-01' },
        NOW,
      )
      await f.commit()
      const owing = await f.tx
        .select()
        .from(receivablesTable)
        .where(eq(receivablesTable.direction, 'i_owe'))
      expect(owing.map((r) => [r.transactionId, r.amountCents])).toEqual([
        [october, 18_650],
      ])
      expect(owing.some((r) => r.transactionId === september)).toBe(false)
      const page = await f.owed.contactOwed(contact.id, NOW)
      expect(page.contact).toMatchObject({
        owedToMeCents: 26_350,
        iOweCents: 0,
      })

      // November's benefit, after the next detection run.
      const november = await f.row('2026-11-05', 37_300, AID_LABEL, f.aid, {
        createdAt: new Date(Date.now() + 60_000),
      })
      expect(await applyRecurringShares(f.tx)).toBe(1)
      await f.commit()
      expect((await f.stats('2026-11')).incomeCents).toBe(18_650)
      const [made] = await f.tx
        .select()
        .from(receivablesTable)
        .where(eq(receivablesTable.transactionId, november))
      expect(made).toMatchObject({ direction: 'i_owe', origin: 'recurring' })
      expect((await f.owed.contactOwed(contact.id, NOW)).contact).toMatchObject(
        { owedToMeCents: 7_700, iOweCents: 0 },
      )

      // The recurring income totals count the owner's part.
      const summary = await f.recurring.summary('2026-10-31')
      expect(summary.credits.monthlyCents).toBe(18_650)
    })
  })

  it('keeps what is owed on a line of the right sign, in the database too', async () => {
    await withFixture(async (f) => {
      const benefit = await f.row('2026-10-05', 37_300, AID_LABEL, f.aid)
      const rent = await f.row('2026-10-01', -90_000, RENT_LABEL, f.housing)
      await f.owed.replaceShares(rent, {
        shares: [{ contactName: 'Maëlle', amountCents: 45_000 }],
      })
      const [contact] = await f.owed.listContacts()

      const refused = async (write: () => Promise<unknown>) => {
        await f.tx.execute(sql`savepoint wrong_sign`)
        await expect(
          (async () => {
            await write()
            await f.commit()
          })(),
        ).rejects.toThrow()
        await f.tx.execute(sql`rollback to savepoint wrong_sign`)
      }
      // Owed to the owner on money in.
      await refused(() =>
        f.tx.insert(receivablesTable).values({
          direction: 'owed_to_me',
          transactionId: benefit,
          contactId: contact.id,
          amountCents: 1_000,
        }),
      )
      // Owed by him on money out of his account.
      await refused(() =>
        f.tx.insert(receivablesTable).values({
          direction: 'i_owe',
          transactionId: rent,
          contactId: contact.id,
          amountCents: 1_000,
        }),
      )
      // A shared income can't become money out.
      await f.owed.replaceShares(benefit, {
        shares: [{ contactId: contact.id, amountCents: 18_650 }],
      })
      await f.commit()
      await refused(() =>
        f.tx
          .update(transactionsTable)
          .set({ amountCents: -37_300 })
          .where(eq(transactionsTable.id, benefit)),
      )
    })
  })
})
