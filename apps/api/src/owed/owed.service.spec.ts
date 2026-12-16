import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException, ConflictException } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BudgetsService } from '#/budgets/budgets.service'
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
import { ManualTransactionsService } from '#/transactions/manual-transactions.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { OwedService } from './owed.service'
import { applyRecurringShares } from './recurring-shares'

/**
 * Money owed (#359) against the migrated test database: the counting rule
 * read through `transaction_lines`, repayments, letting a debt go, shared
 * recurring items and « Quelqu’un a payé pour moi ». Every test runs in a transaction
 * that is rolled back. Synthetic names, labels and amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-10-31T11:00:00Z')
const RENT_LABEL = 'PRLV SEPA AGENCE FICTIVE LOYER'

interface Fixture {
  tx: Tx
  owed: OwedService
  transactions: TransactionsService
  manual: ManualTransactionsService
  budgets: BudgetsService
  accountId: string
  restaurants: string
  housing: string
  energy: string
  misc: string
  refunds: string
  /** Inserts a bank row; returns its id. */
  row: (
    date: string,
    amountCents: number,
    label: string,
    categoryId: string,
    extra?: Partial<typeof transactionsTable.$inferInsert>,
  ) => Promise<string>
  /** Money out of a category in a month, positive cents (the owner's part). */
  spent: (categoryId: string, month?: string) => Promise<number>
  /** Income of a month, every category. */
  income: (month?: string) => Promise<number>
}

describe.skipIf(!process.env.DATABASE_URL)('OwedService (database)', () => {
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
          .values({ name: 'Owed checking', type: 'checking' })
          .returning()
        // Bank rows come from an import (#367).
        const [bankImport] = await tx
          .insert(importsTable)
          .values({
            accountId: account.id,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'fixture',
            committedAt: new Date('2026-10-31T09:00:00Z'),
          })
          .returning()
        const [restaurants, housing, energy, misc, refunds] = await tx
          .insert(categoriesTable)
          .values([
            { slug: 'owed_restaurants', name: 'Restaurants', kind: 'expense' },
            { slug: 'owed_housing', name: 'Logement', kind: 'expense' },
            { slug: 'owed_energy', name: 'Énergie', kind: 'expense' },
            { slug: 'owed_misc', name: 'Divers', kind: 'expense' },
            { slug: 'owed_refunds', name: 'Remboursés', kind: 'income' },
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
          manual: new ManualTransactionsService(database, transactions),
          budgets: new BudgetsService(database),
          accountId: account.id,
          restaurants: restaurants.id,
          housing: housing.id,
          energy: energy.id,
          misc: misc.id,
          refunds: refunds.id,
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
          spent: async (categoryId, month = '2026-10') =>
            0 -
            (await transactions.summary({ month, categoryId })).expenseCents,
          income: async (month = '2026-10') =>
            (await transactions.summary({ month })).incomeCents,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('counts the owner’s part, repayments as neither income nor spending, and a debt let go back in (the issue’s example)', async () => {
    await withFixture(
      async ({
        transactions,
        owed,
        row,
        spent,
        income,
        restaurants,
        housing,
        refunds,
      }) => {
        const dinner = await row(
          '2026-10-10',
          -9_000,
          'CB PIZZERIA FICTIVE',
          restaurants,
        )
        const rent = await row('2026-10-01', -80_000, RENT_LABEL, housing)
        await owed.createShares({
          transactionId: dinner,
          shares: [
            { contactName: 'Alex', amountCents: 3_000 },
            { contactName: 'Sam', amountCents: 3_000 },
          ],
        })
        await owed.createShares({
          transactionId: rent,
          shares: [{ contactName: 'Camille', amountCents: 40_000 }],
        })
        const shared = await transactions.findOne(rent)
        expect(shared.shares).toMatchObject([
          { contactName: 'Camille', amountCents: 40_000, state: 'open' },
        ])

        const fromAlex = await row(
          '2026-10-15',
          3_000,
          'VIR ALEX FICTIF',
          refunds,
        )
        const fromCamille = await row(
          '2026-10-20',
          40_000,
          'VIR CAMILLE FICTIVE',
          refunds,
        )
        const summaryBefore = await owed.summary(NOW)
        const id = (name: string, list = summaryBefore.owedToMe.contacts) =>
          list.find((c) => c.name === name)!
        const alexItem = (await owed.contactOwed(id('Alex').contactId, NOW))
          .owedToMe.open[0]
        const camilleItem = (
          await owed.contactOwed(id('Camille').contactId, NOW)
        ).owedToMe.open[0]
        await owed.linkRepayment(
          {
            transactionId: fromAlex,
            items: [{ receivableId: alexItem.id, amountCents: 3_000 }],
          },
          NOW,
        )
        await owed.linkRepayment(
          {
            transactionId: fromCamille,
            items: [{ receivableId: camilleItem.id, amountCents: 40_000 }],
          },
          NOW,
        )

        expect(await spent(restaurants)).toBe(3_000)
        expect(await spent(housing)).toBe(40_000)
        expect(await income()).toBe(0)

        const summary = await owed.summary(NOW)
        expect(summary.owedToMe.totalCents).toBe(3_000)
        expect(
          summary.owedToMe.contacts.map((c) => [c.name, c.owedCents]),
        ).toEqual([['Sam', 3_000]])
        expect(summary.owedToMe.settled.map((c) => c.name)).toEqual([
          'Alex',
          'Camille',
        ])

        const samId = id('Sam').contactId
        const samItem = (await owed.contactOwed(samId, NOW)).owedToMe.open[0]
        await owed.forgive(samItem.id, { note: 'tant pis' }, NOW)
        const forgiven = await owed.findReceivable(samItem.id)
        expect(forgiven).toMatchObject({ state: 'forgiven', leftCents: 0 })
        expect(await spent(restaurants)).toBe(6_000)
        expect((await owed.summary(NOW)).owedToMe.totalCents).toBe(0)
        const sam = await owed.contactOwed(samId, NOW)
        expect(sam.owedToMe.open).toEqual([])
        expect(sam.owedToMe.history).toMatchObject([
          { state: 'forgiven', amountCents: 3_000, forgivenNote: 'tant pis' },
        ])
        expect(sam.owedToMe.totals).toMatchObject({
          totalCents: 3_000,
          forgivenCents: 3_000,
          openCents: 0,
        })

        // « Réclamer à nouveau »: back to his part.
        await owed.unforgive(samItem.id)
        expect(await spent(restaurants)).toBe(3_000)
        expect((await owed.summary(NOW)).owedToMe.totalCents).toBe(3_000)
      },
    )
  })

  it('lets go part of what is left and still claims the rest (#437, the issue’s example)', async () => {
    await withFixture(
      async ({
        owed,
        transactions,
        row,
        spent,
        income,
        restaurants,
        refunds,
      }) => {
        // A 90 € dinner, Sam owes 60 €, repays 20 €.
        const dinner = await row(
          '2026-10-05',
          -9_000,
          'CB RESTAURANT FICTIF',
          restaurants,
        )
        await owed.createShares({
          transactionId: dinner,
          shares: [{ contactName: 'Sam', amountCents: 6_000 }],
        })
        const shared = await transactions.findOne(dinner)
        const itemId = shared.shares[0].id
        const first = await row('2026-10-10', 2_000, 'VIR SAM FICTIF', refunds)
        await owed.linkRepayment(
          {
            transactionId: first,
            items: [{ receivableId: itemId, amountCents: 2_000 }],
          },
          NOW,
        )
        expect(await spent(restaurants)).toBe(3_000)

        await expect(
          owed.forgive(itemId, { amountCents: 4_001 }, NOW),
        ).rejects.toThrow(BadRequestException)
        // He lets 20 € go and still claims 20 €.
        await owed.forgive(
          itemId,
          { amountCents: 2_000, note: 'sa part du vin' },
          NOW,
        )
        const letGo = await owed.findReceivable(itemId)
        expect(letGo).toMatchObject({
          state: 'open',
          repaidCents: 2_000,
          forgivenCents: 2_000,
          leftCents: 2_000,
          forgivenNote: 'sa part du vin',
        })
        // His spending: 30 € his part + 20 € let go, on the dinner's day.
        expect(await spent(restaurants)).toBe(5_000)
        expect(await spent(restaurants, '2026-11')).toBe(0)
        const sam = await owed.contactOwed(letGo.contactId, NOW)
        expect(sam.owedToMe.totals).toEqual({
          totalCents: 6_000,
          repaidCents: 2_000,
          forgivenCents: 2_000,
          openCents: 2_000,
        })
        expect(sam.owedToMe.open.map((i) => i.id)).toEqual([itemId])
        expect((await owed.summary(NOW)).owedToMe.totalCents).toBe(2_000)

        // A share can't go below what was repaid and let go.
        await expect(
          owed.updateReceivable(itemId, { amountCents: 3_999 }),
        ).rejects.toThrow(BadRequestException)

        // A later 20 € repayment links and settles it.
        const second = await row('2026-10-25', 2_000, 'VIR SAM FICTIF', refunds)
        await expect(
          owed.linkRepayment(
            {
              transactionId: second,
              items: [{ receivableId: itemId, amountCents: 2_001 }],
            },
            NOW,
          ),
        ).rejects.toThrow('The repayment exceeds what is left on an item')
        await owed.linkRepayment(
          {
            transactionId: second,
            items: [{ receivableId: itemId, amountCents: 2_000 }],
          },
          NOW,
        )
        const settled = await owed.findReceivable(itemId)
        expect(settled).toMatchObject({
          state: 'forgiven',
          leftCents: 0,
          repaidCents: 4_000,
          forgivenCents: 2_000,
        })
        expect(await spent(restaurants)).toBe(5_000)
        expect(await income()).toBe(0)
        await expect(owed.forgive(itemId, {}, NOW)).rejects.toThrow(
          'Nothing left to let go',
        )
        const listed = await transactions.findOne(dinner)
        expect(listed.shares).toMatchObject([
          { state: 'forgiven', repaidCents: 4_000, forgivenCents: 2_000 },
        ])

        // « Réclamer à nouveau » gives back what was let go: 20 € owed again.
        await owed.unforgive(itemId)
        const claimed = await owed.findReceivable(itemId)
        expect(claimed).toMatchObject({
          state: 'open',
          forgivenCents: 0,
          forgivenAt: null,
          leftCents: 2_000,
        })
        expect(await spent(restaurants)).toBe(3_000)
      },
    )
  })

  it('lets go part of what the owner owes: only that part leaves his spending (#437)', async () => {
    await withFixture(async ({ transactions, owed, spent, restaurants }) => {
      const debt = await transactions.findOne(
        await owed.createDebt(
          {
            contactName: 'Sam',
            billCents: 9_000,
            partCents: 3_000,
            categoryId: restaurants,
            bookingDate: '2026-10-12',
          },
          NOW,
        ),
      )
      expect(await spent(restaurants)).toBe(3_000)
      await owed.forgive(debt.shares[0].id, { amountCents: 1_000 }, NOW)
      const item = await owed.findReceivable(debt.shares[0].id)
      expect(item).toMatchObject({ state: 'open', leftCents: 2_000 })
      expect(await spent(restaurants)).toBe(2_000)
      // Everything left by default.
      await owed.forgive(debt.shares[0].id, {}, NOW)
      expect(await owed.findReceivable(debt.shares[0].id)).toMatchObject({
        state: 'forgiven',
        forgivenCents: 3_000,
        leftCents: 0,
      })
      expect(await spent(restaurants)).toBe(0)
    })
  })

  it('settles several items with one transfer, partly, and leaves the rest of a larger transfer in its category', async () => {
    await withFixture(
      async ({ owed, row, spent, income, housing, energy, refunds }) => {
        const rent = await row('2026-10-01', -80_000, RENT_LABEL, housing)
        const power = await row(
          '2026-10-03',
          -12_000,
          'PRLV ENERGIE FICTIVE',
          energy,
        )
        await owed.createShares({
          transactionId: rent,
          shares: [{ contactName: 'Camille', amountCents: 40_000 }],
        })
        await owed.createShares({
          transactionId: power,
          shares: [{ contactName: 'Camille', amountCents: 6_000 }],
        })
        const transfer = await row('2026-10-20', 30_000, 'VIR CAMILLE', refunds)
        const options = await owed.repaymentOptions(transfer)
        expect(options).toMatchObject({
          direction: 'owed_to_me',
          amountCents: 30_000,
          availableCents: 30_000,
        })
        const [rentItem, energyItem] = options.items
        expect(rentItem.amountCents).toBe(40_000)

        // 300 € for the rent: 100 € + 60 € still owed, both listed.
        await owed.linkRepayment(
          {
            transactionId: transfer,
            items: [{ receivableId: rentItem.id, amountCents: 30_000 }],
          },
          NOW,
        )
        const camille = await owed.contactOwed(rentItem.contactId, NOW)
        expect(camille.owedToMe.open.map((i) => i.leftCents)).toEqual([
          10_000, 6_000,
        ])

        // A 500 € transfer for the rest (160 €): 340 € stay income.
        const bigger = await row('2026-10-25', 50_000, 'VIR CAMILLE', refunds)
        const suggested = await owed.repaymentOptions(bigger)
        expect(suggested.suggestion).toEqual([
          { receivableId: rentItem.id, amountCents: 10_000 },
          { receivableId: energyItem.id, amountCents: 6_000 },
        ])
        const result = await owed.linkRepayment(
          { transactionId: bigger, items: suggested.suggestion },
          NOW,
        )
        expect(result).toMatchObject({ linkedCents: 16_000, restCents: 34_000 })
        expect(await income()).toBe(34_000)
        expect(await spent(housing)).toBe(40_000)
        expect(await spent(energy)).toBe(6_000)
        expect((await owed.summary(NOW)).owedToMe.totalCents).toBe(0)
      },
    )
  })

  it('settles rent and energy with one 460 € transfer', async () => {
    await withFixture(
      async ({ owed, row, income, housing, energy, refunds }) => {
        const rent = await row('2026-10-01', -80_000, RENT_LABEL, housing)
        const power = await row('2026-10-03', -12_000, 'PRLV ENERGIE', energy)
        await owed.createShares({
          transactionId: rent,
          shares: [{ contactName: 'Camille', amountCents: 40_000 }],
        })
        await owed.createShares({
          transactionId: power,
          shares: [{ contactName: 'Camille', amountCents: 6_000 }],
        })
        const transfer = await row('2026-10-28', 46_000, 'VIR CAMILLE', refunds)
        const options = await owed.repaymentOptions(transfer)
        expect(options.exact).toBe(true)
        await owed.linkRepayment(
          { transactionId: transfer, items: options.suggestion },
          NOW,
        )
        const camille = await owed.contactOwed(options.contactId!, NOW)
        expect(camille.owedToMe.open).toEqual([])
        expect(camille.owedToMe.history.map((i) => i.state)).toEqual([
          'repaid',
          'repaid',
        ])
        expect(await income()).toBe(0)
      },
    )
  })

  it('refuses shares above the expense and repayments past the transfer or an item', async () => {
    await withFixture(async ({ owed, row, restaurants, refunds }) => {
      const dinner = await row('2026-10-10', -9_000, 'CB RESTO', restaurants)
      await expect(
        owed.createShares({
          transactionId: dinner,
          shares: [
            { contactName: 'Alex', amountCents: 5_000 },
            { contactName: 'Sam', amountCents: 5_000 },
          ],
        }),
      ).rejects.toBeInstanceOf(BadRequestException)
      await owed.createShares({
        transactionId: dinner,
        shares: [{ contactName: 'Alex', amountCents: 3_000 }],
      })
      await expect(
        owed.createShares({
          transactionId: dinner,
          shares: [{ contactName: 'alex', amountCents: 1_000 }],
        }),
      ).rejects.toBeInstanceOf(ConflictException)

      const [item] = (await owed.summary(NOW)).owedToMe.contacts
      const { owedToMe } = await owed.contactOwed(item.contactId, NOW)
      const small = await row('2026-10-15', 2_000, 'VIR ALEX', refunds)
      await expect(
        owed.linkRepayment(
          {
            transactionId: small,
            items: [{ receivableId: owedToMe.open[0].id, amountCents: 2_500 }],
          },
          NOW,
        ),
      ).rejects.toThrow('exceeds the transfer')
      const big = await row('2026-10-16', 9_000, 'VIR ALEX', refunds)
      await expect(
        owed.linkRepayment(
          {
            transactionId: big,
            items: [{ receivableId: owedToMe.open[0].id, amountCents: 3_500 }],
          },
          NOW,
        ),
      ).rejects.toThrow('exceeds what is left')
      // Money out cannot repay what is owed to the owner.
      await expect(
        owed.linkRepayment(
          {
            transactionId: dinner,
            items: [{ receivableId: owedToMe.open[0].id, amountCents: 1_000 }],
          },
          NOW,
        ),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })

  it('« Quelqu’un a payé pour moi »: the owner’s part is his spending on the day, his repayment neither spending nor income, and a debt let go leaves his spending', async () => {
    await withFixture(
      async ({ transactions, owed, row, spent, income, restaurants, misc }) => {
        const debt = await transactions.findOne(
          await owed.createDebt(
            {
              contactName: 'Sam',
              billCents: 9_000,
              partCents: 3_000,
              categoryId: restaurants,
              bookingDate: '2026-10-12',
            },
            NOW,
          ),
        )
        expect(debt).toMatchObject({
          accountId: null,
          paidByContactName: 'Sam',
          amountCents: -3_000,
          shares: [
            { direction: 'i_owe', amountCents: 3_000, billCents: 9_000 },
          ],
        })
        expect(await spent(restaurants)).toBe(3_000)
        const summary = await owed.summary(NOW)
        expect(summary.iOwe.contacts).toMatchObject([
          { name: 'Sam', owedCents: 3_000 },
        ])

        const toSam = await row('2026-10-20', -3_000, 'VIR SAM', misc)
        const options = await owed.repaymentOptions(toSam)
        expect(options).toMatchObject({ direction: 'i_owe', exact: true })
        await owed.linkRepayment(
          { transactionId: toSam, items: options.suggestion },
          NOW,
        )
        expect(await spent(restaurants)).toBe(3_000)
        expect(await spent(misc)).toBe(0)
        expect(await income()).toBe(0)
        expect((await owed.summary(NOW)).iOwe.totalCents).toBe(0)

        // Another one, which Sam lets go: it leaves the owner's spending.
        const second = await transactions.findOne(
          await owed.createDebt(
            {
              contactName: 'Sam',
              billCents: 6_000,
              partCents: 2_000,
              categoryId: restaurants,
              bookingDate: '2026-10-22',
            },
            NOW,
          ),
        )
        expect(await spent(restaurants)).toBe(5_000)
        await owed.forgive(second.shares[0].id, {}, NOW)
        expect(await spent(restaurants)).toBe(3_000)
      },
    )
  })

  it('computes the parts of « Quelqu’un a payé pour moi » and refuses a part above the bill', async () => {
    await withFixture(async ({ owed, restaurants }) => {
      await expect(
        owed.createDebt(
          {
            contactName: 'Sam',
            billCents: 9_000,
            partCents: 9_001,
            categoryId: restaurants,
          },
          NOW,
        ),
      ).rejects.toThrow('partCents cannot exceed billCents')
    })
  })

  it('keeps the two lists apart: Sam owes 75 € and is owed 30 €', async () => {
    await withFixture(async ({ owed, row, restaurants }) => {
      const concert = await row(
        '2026-10-05',
        -15_000,
        'CB BILLETTERIE',
        restaurants,
      )
      await owed.createShares({
        transactionId: concert,
        shares: [{ contactName: 'Sam', amountCents: 7_500 }],
      })
      await owed.createDebt(
        {
          contactName: 'Sam',
          billCents: 9_000,
          partCents: 3_000,
          categoryId: restaurants,
          bookingDate: '2026-10-12',
        },
        NOW,
      )
      const summary = await owed.summary(NOW)
      expect(summary.owedToMe.contacts).toMatchObject([
        { name: 'Sam', owedCents: 7_500 },
      ])
      expect(summary.iOwe.contacts).toMatchObject([
        { name: 'Sam', owedCents: 3_000 },
      ])
      const contacts = await owed.listContacts()
      expect(contacts).toMatchObject([
        { name: 'Sam', owedToMeCents: 7_500, iOweCents: 3_000 },
      ])
    })
  })

  it('shares each later charge of a recurring item, and a new share changes later charges only', async () => {
    await withFixture(
      async ({ tx, owed, row, accountId, housing, refunds }) => {
        const { merchantKey } = normalizeLabel(RENT_LABEL, -80_000)
        const [item] = await tx
          .insert(recurringItemsTable)
          .values({
            accountId,
            merchantKey: merchantKey!,
            direction: 'debit',
            name: 'Loyer',
            status: 'confirmed',
            isFixedCost: true,
            cadence: 'monthly',
            amountType: 'fixed',
            typicalAmountCents: 80_000,
            confidence: 1,
            lastSeenDate: '2026-10-01',
            nextExpectedDate: '2026-11-01',
          })
          .returning()
        const august = await row('2026-08-01', -80_000, RENT_LABEL, housing)
        const september = await row('2026-09-01', -80_000, RENT_LABEL, housing)
        const october = await row('2026-10-01', -80_000, RENT_LABEL, housing)

        const share = await owed.setRecurringShare(
          item.id,
          { contactName: 'Camille', bps: 5_000, from: '2026-09-01' },
          NOW,
        )
        expect(share).toMatchObject({ contactName: 'Camille', bps: 5_000 })
        const amounts = async () =>
          new Map(
            (await tx.select().from(receivablesTable)).map((r) => [
              r.transactionId,
              [r.amountCents, r.origin],
            ]),
          )
        expect(await amounts()).toEqual(
          new Map([
            [september, [40_000, 'recurring']],
            [october, [40_000, 'recurring']],
          ]),
        )
        expect((await amounts()).has(august)).toBe(false)

        // From now on Camille pays a fixed 300 €: later charges only.
        await owed.setRecurringShare(
          item.id,
          {
            contactId: share.contactId,
            amountCents: 30_000,
            from: '2026-09-01',
          },
          NOW,
        )
        const november = await row('2026-11-01', -80_000, RENT_LABEL, housing, {
          createdAt: new Date(Date.now() + 60_000),
        })
        expect(await applyRecurringShares(tx)).toBe(1)
        expect((await amounts()).get(november)).toEqual([30_000, 'recurring'])
        expect((await amounts()).get(october)).toEqual([40_000, 'recurring'])
        // Idempotent.
        expect(await applyRecurringShares(tx)).toBe(0)

        // October's repayment, expected then received.
        const october31 = '2026-10-31'
        const before = await owed.expected('2026-10', october31)
        expect(before).toMatchObject([
          {
            name: 'Loyer',
            contactName: 'Camille',
            expectedCents: 40_000,
            receivedCents: 0,
            status: 'expected',
            date: october31,
          },
        ])
        const transfer = await row('2026-10-28', 40_000, 'VIR CAMILLE', refunds)
        await owed.linkRepayment(
          {
            transactionId: transfer,
            items: [
              { receivableId: before[0].receivableId!, amountCents: 40_000 },
            ],
          },
          NOW,
        )
        expect(await owed.expected('2026-10', october31)).toMatchObject([
          { status: 'received', receivedCents: 40_000 },
        ])
      },
    )
  })

  it('suggests a matching transfer in the review queue', async () => {
    await withFixture(async ({ owed, row, restaurants, refunds }) => {
      const dinner = await row('2026-10-10', -9_000, 'CB RESTO', restaurants)
      await owed.createShares({
        transactionId: dinner,
        shares: [{ contactName: 'Alex', amountCents: 3_000 }],
      })
      const [alex] = await owed.listContacts()
      await owed.updateContact(alex.id, { matchLabels: ['Alex Fictif'] })
      const transfer = await row(
        '2026-10-15',
        3_000,
        'VIR SEPA ALEX FICTIF',
        refunds,
      )
      await row('2026-10-16', 3_000, 'VIR SEPA AUTRE PERSONNE', refunds)
      const suggestions = await owed.repaymentSuggestions(NOW)
      expect(suggestions).toMatchObject([
        {
          transactionId: transfer,
          contactName: 'Alex',
          direction: 'owed_to_me',
          links: [{ amountCents: 3_000 }],
        },
      ])
    })
  })

  it('keeps an unshared month unchanged and refuses to split a shared expense', async () => {
    await withFixture(
      async ({ owed, transactions, row, spent, restaurants, misc }) => {
        const dinner = await row('2026-10-10', -9_000, 'CB RESTO', restaurants)
        expect(await spent(restaurants)).toBe(9_000)
        await owed.replaceShares(dinner, {
          shares: [{ contactName: 'Alex', amountCents: 4_500 }],
        })
        expect(await spent(restaurants)).toBe(4_500)
        await expect(
          transactions.split(dinner, [
            { categoryId: restaurants, amountCents: -6_000 },
            { categoryId: misc, amountCents: -3_000 },
          ]),
        ).rejects.toThrow('shared')
        // « J’ai payé pour quelqu’un » with nobody stops sharing it.
        await owed.replaceShares(dinner, { shares: [] })
        const after = await transactions.findOne(dinner)
        expect(after.shares).toEqual([])
        expect(await spent(restaurants)).toBe(9_000)
      },
    )
  })

  describe('deleting a share repaid or let go (#438)', () => {
    /** A share of 60 € on a 90 € dinner, 20 € of it repaid by transfer. */
    async function repaidShare(
      f: Fixture,
      dinner: string,
      contactName = 'Sam',
    ) {
      await f.owed.createShares({
        transactionId: dinner,
        shares: [{ contactName, amountCents: 6_000 }],
      })
      const shared = await f.transactions.findOne(dinner)
      const share = shared.shares[0]
      const transfer = await f.row(
        '2026-10-15',
        2_000,
        `VIR ${contactName.toUpperCase()} FICTIF`,
        f.refunds,
      )
      const { payments } = await f.owed.linkRepayment(
        {
          transactionId: transfer,
          items: [{ receivableId: share.id, amountCents: 2_000 }],
        },
        NOW,
      )
      return { share, payment: payments[0] }
    }

    it('refuses to delete a repaid share: the repayment stays neither income nor spending', async () => {
      await withFixture(async (f) => {
        const dinner = await f.row(
          '2026-10-10',
          -9_000,
          'CB PIZZERIA FICTIVE',
          f.restaurants,
        )
        const { share, payment } = await repaidShare(f, dinner)
        expect(await f.income()).toBe(0)
        expect(await f.spent(f.restaurants)).toBe(3_000)

        await expect(f.owed.deleteReceivable(share.id)).rejects.toThrow(
          new ConflictException(
            'A share already repaid or let go cannot be removed',
          ),
        )
        expect(await f.income()).toBe(0)
        expect(await f.spent(f.restaurants)).toBe(3_000)

        // Once the owner unlinks the repayment, the share can go.
        await f.owed.deletePayment(payment.id)
        await f.owed.deleteReceivable(share.id)
        expect(await f.spent(f.restaurants)).toBe(9_000)
      })
    })

    it('refuses to delete a share let go, and deletes an open one', async () => {
      await withFixture(async (f) => {
        const dinner = await f.row(
          '2026-10-10',
          -9_000,
          'CB PIZZERIA FICTIVE',
          f.restaurants,
        )
        await f.owed.createShares({
          transactionId: dinner,
          shares: [
            { contactName: 'Alex', amountCents: 3_000 },
            { contactName: 'Sam', amountCents: 3_000 },
          ],
        })
        const shared = await f.transactions.findOne(dinner)
        const [alex, sam] = ['Alex', 'Sam'].map(
          (name) => shared.shares.find((s) => s.contactName === name)!,
        )
        await f.owed.forgive(sam.id, {}, NOW)
        await expect(f.owed.deleteReceivable(sam.id)).rejects.toBeInstanceOf(
          ConflictException,
        )
        // An open share goes, its expense stays.
        await f.owed.deleteReceivable(alex.id)
        const after = await f.transactions.findOne(dinner)
        expect(after.shares.map((s) => s.contactName)).toEqual(['Sam'])
        expect(await f.spent(f.restaurants)).toBe(9_000)
      })
    })

    it('refuses to delete a repaid debt « Quelqu’un a payé pour moi » with its expense', async () => {
      await withFixture(async (f) => {
        const debt = await f.transactions.findOne(
          await f.owed.createDebt(
            {
              contactName: 'Sam',
              billCents: 9_000,
              partCents: 3_000,
              categoryId: f.restaurants,
              bookingDate: '2026-10-12',
            },
            NOW,
          ),
        )
        const toSam = await f.row('2026-10-20', -3_000, 'VIR SAM', f.misc)
        await f.owed.linkRepayment(
          {
            transactionId: toSam,
            items: [{ receivableId: debt.shares[0].id, amountCents: 3_000 }],
          },
          NOW,
        )
        await expect(
          f.owed.deleteReceivable(debt.shares[0].id),
        ).rejects.toBeInstanceOf(ConflictException)
        expect(await f.spent(f.misc)).toBe(0)
        expect(await f.spent(f.restaurants)).toBe(3_000)
      })
    })

    it('refuses to delete a manual expense carrying a repaid or let-go share, and deletes one without', async () => {
      await withFixture(async (f) => {
        const entry = (amountCents: number) =>
          f.manual.create(
            {
              amountCents,
              categoryId: f.restaurants,
              bookingDate: '2026-10-10',
              accountId: f.accountId,
              label: 'Pizzeria fictive',
            },
            NOW,
          )
        const repaid = await entry(9_000)
        await repaidShare(f, repaid.id)
        expect(await f.income()).toBe(0)
        await expect(f.manual.remove(repaid.id)).rejects.toThrow(
          new ConflictException(
            'A share already repaid or let go cannot be removed',
          ),
        )
        expect(await f.income()).toBe(0)
        expect(await f.spent(f.restaurants)).toBe(3_000)

        const forgiven = await entry(4_000)
        await f.owed.createShares({
          transactionId: forgiven.id,
          shares: [{ contactName: 'Alex', amountCents: 2_000 }],
        })
        const shared = await f.transactions.findOne(forgiven.id)
        await f.owed.forgive(shared.shares[0].id, {}, NOW)
        await expect(f.manual.remove(forgiven.id)).rejects.toBeInstanceOf(
          ConflictException,
        )

        // An open share goes with its expense.
        const open = await entry(5_000)
        await f.owed.createShares({
          transactionId: open.id,
          shares: [{ contactName: 'Camille', amountCents: 2_500 }],
        })
        await f.manual.remove(open.id)
        const left = await f.tx
          .select({ id: receivablesTable.id })
          .from(receivablesTable)
          .where(eq(receivablesTable.transactionId, open.id))
        expect(left).toEqual([])
        expect(await f.spent(f.restaurants)).toBe(3_000 + 4_000)
      })
    })
  })

  describe('offsetting what is owed both ways (#484)', () => {
    /** Camille owes 40 € on a dinner, the owner owes her 25 € on a cinema. */
    async function camille(f: Fixture) {
      const dinner = await f.row(
        '2026-10-08',
        -8_000,
        'CB BRASSERIE FICTIVE',
        f.restaurants,
      )
      await f.owed.createShares({
        transactionId: dinner,
        shares: [{ contactName: 'Camille', amountCents: 4_000 }],
      })
      await f.owed.createDebt(
        {
          contactName: 'Camille',
          billCents: 5_000,
          partCents: 2_500,
          categoryId: f.misc,
          bookingDate: '2026-10-12',
        },
        NOW,
      )
      const [contact] = await f.owed.listContacts()
      return contact.id
    }

    /** Spending, income and savings of a month, every category. */
    const stats = (f: Fixture) => f.transactions.summary({ month: '2026-10' })

    /** Runs the deferred offset checks now, as a commit would. */
    const commitChecks = (f: Fixture) =>
      f.tx.execute(sql`set constraints all immediate`)

    it('proposes it, settles 25 € each side leaving 15 €, changes no statistic, and undoes it exactly', async () => {
      await withFixture(async (f) => {
        const id = await camille(f)
        const before = await stats(f)
        const summary = await f.owed.summary(NOW)
        expect(summary.offers).toMatchObject([
          {
            contactId: id,
            contactName: 'Camille',
            owedToMeCents: 4_000,
            iOweCents: 2_500,
            amountCents: 2_500,
          },
        ])
        expect(summary.owedToMe.contacts).toMatchObject([
          { name: 'Camille', owedCents: 4_000, netCents: 1_500 },
        ])

        const offset = await f.owed.createOffset(id, {}, NOW)
        expect(offset).toMatchObject({
          contactId: id,
          amountCents: 2_500,
          offsetOn: '2026-10-31',
          automatic: false,
        })
        await commitChecks(f)

        const page = await f.owed.contactOwed(id, NOW)
        expect(page.contact).toMatchObject({
          owedToMeCents: 1_500,
          iOweCents: 0,
        })
        expect(page.offsets).toEqual([offset])
        expect(page.offer).toBeNull()
        expect(page.owedToMe.open).toMatchObject([
          {
            leftCents: 1_500,
            payments: [{ amountCents: 2_500, offsetId: offset.id }],
          },
        ])
        expect(page.iOwe.history).toMatchObject([
          {
            state: 'repaid',
            payments: [{ amountCents: 2_500, offsetId: offset.id }],
          },
        ])
        expect(await stats(f)).toEqual(before)
        expect((await f.owed.summary(NOW)).offers).toEqual([])

        // One side can't be unlinked alone.
        const side = page.owedToMe.open[0].payments[0]
        await expect(f.owed.deletePayment(side.id)).rejects.toThrow(
          ConflictException,
        )

        await f.owed.deleteOffset(offset.id)
        await commitChecks(f)
        const undone = await f.owed.contactOwed(id, NOW)
        expect(undone.contact).toMatchObject({
          owedToMeCents: 4_000,
          iOweCents: 2_500,
        })
        expect(undone.offsets).toEqual([])
        expect(await stats(f)).toEqual(before)
      })
    })

    it('suggests a later 15 € transfer from Camille as settling the rest', async () => {
      await withFixture(async (f) => {
        const id = await camille(f)
        await f.owed.updateContact(id, { matchLabels: ['Camille Fictive'] })
        await f.owed.createOffset(id, {}, NOW)
        const transfer = await f.row(
          '2026-10-30',
          1_500,
          'VIR SEPA CAMILLE FICTIVE',
          f.refunds,
        )
        expect(await f.owed.repaymentSuggestions(NOW)).toMatchObject([
          {
            transactionId: transfer,
            contactId: id,
            links: [{ amountCents: 1_500 }],
          },
        ])
      })
    })

    it('offsets the items ticked, and refuses two amounts, another contact’s item, or past what is left', async () => {
      await withFixture(async (f) => {
        const id = await camille(f)
        const page = await f.owed.contactOwed(id, NOW)
        const owed = page.owedToMe.open[0].id
        const owe = page.iOwe.open[0].id
        await f.owed.createDebt(
          {
            contactName: 'Sam',
            billCents: 2_000,
            partCents: 1_000,
            categoryId: f.misc,
            bookingDate: '2026-10-12',
          },
          NOW,
        )
        const sam = (await f.owed.listContacts()).find((c) => c.name === 'Sam')!
        const samItem = (await f.owed.contactOwed(sam.id, NOW)).iOwe.open[0].id

        await expect(
          f.owed.createOffset(
            id,
            {
              items: [
                { receivableId: owed, amountCents: 2_000 },
                { receivableId: owe, amountCents: 1_500 },
              ],
            },
            NOW,
          ),
        ).rejects.toThrow('the same amount on each side')
        await expect(
          f.owed.createOffset(
            id,
            {
              items: [
                { receivableId: owed, amountCents: 1_000 },
                { receivableId: samItem, amountCents: 1_000 },
              ],
            },
            NOW,
          ),
        ).rejects.toThrow('items of this contact only')
        await expect(
          f.owed.createOffset(
            id,
            {
              items: [
                { receivableId: owed, amountCents: 3_000 },
                { receivableId: owe, amountCents: 3_000 },
              ],
            },
            NOW,
          ),
        ).rejects.toThrow('exceeds what is left')
        // Sam is only owed: nothing to offset.
        await expect(f.owed.createOffset(sam.id, {}, NOW)).rejects.toThrow(
          BadRequestException,
        )

        const ticked = await f.owed.createOffset(
          id,
          {
            items: [
              { receivableId: owed, amountCents: 1_000 },
              { receivableId: owe, amountCents: 1_000 },
            ],
          },
          NOW,
        )
        expect(ticked.amountCents).toBe(1_000)
        await commitChecks(f)
        expect((await f.owed.contactOwed(id, NOW)).contact).toMatchObject({
          owedToMeCents: 3_000,
          iOweCents: 1_500,
        })
      })
    })

    it('« Toujours compenser »: offsets what is open when turned on, and each new debt without asking', async () => {
      await withFixture(async (f) => {
        const id = await camille(f)
        const turnedOn = await f.owed.updateContact(id, { alwaysOffset: true })
        expect(turnedOn).toMatchObject({
          alwaysOffset: true,
          owedToMeCents: 1_500,
          iOweCents: 0,
        })
        await f.owed.createDebt(
          {
            contactId: id,
            billCents: 2_000,
            partCents: 1_000,
            categoryId: f.misc,
            bookingDate: '2026-10-20',
          },
          NOW,
        )
        await commitChecks(f)
        const page = await f.owed.contactOwed(id, NOW)
        expect(page.contact).toMatchObject({
          owedToMeCents: 500,
          iOweCents: 0,
        })
        expect(
          page.offsets
            .map((o) => [o.amountCents, o.automatic])
            .sort((a, b) => Number(a[0]) - Number(b[0])),
        ).toEqual([
          [1_000, true],
          [2_500, true],
        ])
      })
    })
  })
})
