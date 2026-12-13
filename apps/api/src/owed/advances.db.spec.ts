import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException, ConflictException } from '@nestjs/common'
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
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { normalizeLabel } from '#/imports/normalize/label'
import { RecurringService } from '#/recurring/recurring.service'
import { TransactionEditService } from '#/transactions/edit/transaction-edit.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { OwedService } from './owed.service'
import { PayAheadService } from './pay-ahead.service'
import { applyRecurringShares } from './recurring-shares'

/**
 * Shares paid ahead for a shared charge still expected (#1038, « réglé
 * d'avance ») against the migrated test database: linking, counting,
 * becoming the charge's repayment once it is booked, the review queue's
 * suggestion and the database rules. Rolled back; synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-10-31T11:00:00Z')
const TODAY = '2026-10-31'
const LABEL = 'PRLV SEPA FIBRE FICTIVE'

interface Fixture {
  tx: Tx
  owed: OwedService
  edits: TransactionEditService
  itemId: string
  contactId: string
  /** Inserts a bank row; returns its id. */
  row: (
    date: string,
    amountCents: number,
    label: string,
    categoryId: string,
    extra?: Partial<typeof transactionsTable.$inferInsert>,
  ) => Promise<string>
  internet: string
  refunds: string
  income: (month?: string) => Promise<number>
}

describe.skipIf(!process.env.DATABASE_URL)('Paid ahead (#1038)', () => {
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
          .values({ name: 'Ahead checking', type: 'checking' })
          .returning()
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
        const [internet, refunds] = await tx
          .insert(categoriesTable)
          .values([
            { slug: 'ahead_internet', name: 'Internet', kind: 'expense' },
            { slug: 'ahead_refunds', name: 'Remboursés', kind: 'income' },
          ])
          .returning()
        const database = { db: tx } as never
        const transactions = new TransactionsService(database)
        const owed = new OwedService(
          database,
          transactions,
          new RecurringService(database),
        )
        const row: Fixture['row'] = async (
          date,
          amountCents,
          label,
          categoryId,
          extra = {},
        ) => {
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
        }
        // A monthly 30 € charge on the 1st, half of it Camille's.
        const { merchantKey } = normalizeLabel(LABEL, -3_000)
        const [item] = await tx
          .insert(recurringItemsTable)
          .values({
            accountId: account.id,
            merchantKey: merchantKey!,
            direction: 'debit',
            name: 'Fibre',
            status: 'confirmed',
            isFixedCost: true,
            cadence: 'monthly',
            amountType: 'fixed',
            typicalAmountCents: 3_000,
            confidence: 1,
            lastSeenDate: '2026-10-01',
            nextExpectedDate: '2026-11-01',
          })
          .returning()
        await row('2026-09-01', -3_000, LABEL, internet.id)
        await row('2026-10-01', -3_000, LABEL, internet.id)
        const share = await owed.setRecurringShare(
          item.id,
          { contactName: 'Camille', bps: 5_000, from: '2026-11-01' },
          NOW,
        )
        await owed.updateContact(share.contactId, {
          matchLabels: ['Camille Fictive'],
        })
        await fn({
          tx,
          owed,
          edits: new TransactionEditService(database),
          itemId: item.id,
          contactId: share.contactId,
          row,
          internet: internet.id,
          refunds: refunds.id,
          income: async (month = '2026-10') =>
            (await transactions.summary({ month })).incomeCents,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('suggests, links and counts a share paid ahead, then makes it the charge’s repayment once booked', async () => {
    await withFixture(
      async ({
        tx,
        owed,
        itemId,
        contactId,
        row,
        internet,
        refunds,
        income,
      }) => {
        const before = await income()
        const transfer = await row(
          '2026-10-30',
          1_500,
          'VIR SEPA CAMILLE FICTIVE',
          refunds,
        )
        expect(await income()).toBe(before + 1_500)

        // « Réglé d'avance ? » in the review queue.
        const suggestions = await owed.repaymentSuggestions(NOW)
        expect(suggestions).toMatchObject([
          {
            transactionId: transfer,
            contactId,
            links: [],
            charges: [
              {
                recurringItemId: itemId,
                month: '2026-11',
                expectedCents: 1_500,
              },
            ],
          },
        ])
        // « Régler d'avance » on her page: the charge and the transfer.
        expect(
          await owed.expectedRepayments.payAheadOptions(contactId, NOW),
        ).toMatchObject({
          charges: [{ recurringItemId: itemId, month: '2026-11' }],
          moneyIn: [{ transactionId: transfer, amountCents: 1_500 }],
        })
        // « On me rembourse » lists the charge to come for her.
        const options = await owed.repaymentOptions(transfer, { now: NOW })
        expect(options.contactId).toBe(contactId)
        expect(options.expected).toMatchObject([
          { recurringItemId: itemId, month: '2026-11', expectedCents: 1_500 },
        ])

        await owed.expectedRepayments.linkAdvance(
          {
            transactionId: transfer,
            items: suggestions[0].charges.map((charge) => ({
              recurringItemId: charge.recurringItemId,
              month: charge.month,
              amountCents: charge.expectedCents,
            })),
          },
          NOW,
        )
        // Neither income nor spending, and counted as received.
        expect(await income()).toBe(before)
        expect(await owed.expected('2026-11', TODAY)).toMatchObject([
          {
            receivableId: null,
            receivedCents: 1_500,
            status: 'received',
            advances: [{ amountCents: 1_500, transactionId: transfer }],
          },
        ])
        expect(await owed.repaymentSuggestions(NOW)).toEqual([])
        // Nothing left to pay ahead, nor past the transfer.
        await expect(
          owed.expectedRepayments.linkAdvance(
            {
              items: [
                { recurringItemId: itemId, month: '2026-11', amountCents: 1 },
              ],
            },
            NOW,
          ),
        ).rejects.toBeInstanceOf(BadRequestException)

        // November's charge is booked: its receivable is born repaid.
        const november = await row('2026-11-01', -3_000, LABEL, internet, {
          createdAt: new Date(Date.now() + 60_000),
        })
        await applyRecurringShares(tx)
        const [receivable] = await tx
          .select()
          .from(receivablesTable)
          .where(eq(receivablesTable.transactionId, november))
        const payments = await tx
          .select()
          .from(receivablePaymentsTable)
          .where(eq(receivablePaymentsTable.receivableId, receivable.id))
        expect(payments).toMatchObject([
          { amountCents: 1_500, transactionId: transfer, paidOn: '2026-10-30' },
        ])
        expect(await tx.select().from(receivableAdvancesTable)).toEqual([])
        expect(await income()).toBe(before)
        // A booked charge takes repayments, not advances.
        await expect(
          owed.expectedRepayments.linkAdvance(
            {
              items: [
                { recurringItemId: itemId, month: '2026-11', amountCents: 1 },
              ],
            },
            NOW,
          ),
        ).rejects.toBeInstanceOf(ConflictException)
      },
    )
  })

  it('unlinks an advance, refuses a past month, and keeps one whose charge never came as held for her', async () => {
    await withFixture(
      async ({ tx, owed, itemId, contactId, row, refunds, income }) => {
        const before = await income()
        const transfer = await row('2026-10-30', 1_500, 'VIR CAMILLE', refunds)
        const { advances } = await owed.expectedRepayments.linkAdvance(
          {
            transactionId: transfer,
            items: [
              { recurringItemId: itemId, month: '2026-11', amountCents: 1_000 },
            ],
          },
          NOW,
        )
        expect(await income()).toBe(before + 500)
        await owed.expectedRepayments.deleteAdvance(advances[0].id)
        expect(await income()).toBe(before + 1_500)

        await expect(
          owed.expectedRepayments.linkAdvance(
            {
              items: [
                { recurringItemId: itemId, month: '2026-09', amountCents: 100 },
              ],
            },
            NOW,
          ),
        ).rejects.toBeInstanceOf(BadRequestException)

        // Paid ahead for November, the month went by without the charge.
        await tx.insert(receivableAdvancesTable).values({
          contactId,
          recurringItemId: itemId,
          dueMonth: '2026-09-01',
          transactionId: transfer,
          amountCents: 700,
          paidOn: '2026-08-30',
        })
        const page = await owed.contactOwed(contactId, NOW)
        expect(page.heldAdvances).toMatchObject([
          { name: 'Fibre', month: '2026-09', amountCents: 700 },
        ])
      },
    )
  })

  it('« Toujours régler d’avance »: links her money in ahead on its own, the rest stays income (#1070)', async () => {
    await withFixture(
      async ({ tx, owed, itemId, contactId, row, refunds, income }) => {
        const payAhead = new PayAheadService({ db: tx } as never, owed)
        const before = await income()
        const transfer = await row(
          '2026-10-30',
          2_000,
          'VIR SEPA CAMILLE FICTIVE',
          refunds,
        )
        // Off: nothing is linked without asking.
        expect(await payAhead.run(NOW)).toBe(0)
        expect(await income()).toBe(before + 2_000)

        // Turned on: her transfer pays November's 15 € ahead.
        const contact = await owed.updateContact(contactId, {
          alwaysPayAhead: true,
        })
        expect(contact.alwaysPayAhead).toBe(true)
        expect(await payAhead.run(NOW, [contactId])).toBe(1_500)
        expect(await income()).toBe(before + 500)
        expect(await owed.expected('2026-11', TODAY)).toMatchObject([
          { recurringItemId: itemId, receivedCents: 1_500 },
        ])
        expect(
          (await owed.repaymentSuggestions(NOW)).map((s) => s.transactionId),
        ).not.toContain(transfer)

        // Nothing left to pay ahead: a second run changes nothing.
        expect(await payAhead.run(NOW)).toBe(0)
      },
    )
  })

  it('pays ahead and unlinks from the transaction editor in one save', async () => {
    await withFixture(async ({ owed, edits, itemId, row, refunds, income }) => {
      const before = await income()
      const transfer = await row('2026-10-30', 1_500, 'VIR CAMILLE', refunds)
      await edits.save(
        transfer,
        {
          repayments: {
            advance: {
              items: [
                {
                  recurringItemId: itemId,
                  month: '2026-11',
                  amountCents: 1_500,
                },
              ],
            },
          },
        },
        NOW,
      )
      expect(await income()).toBe(before)
      const options = await owed.repaymentOptions(transfer, { now: NOW })
      expect(options.advances).toMatchObject([
        { name: 'Fibre', month: '2026-11', amountCents: 1_500 },
      ])
      expect(options.expected).toEqual([])
      await edits.save(
        transfer,
        { repayments: { unlinkAdvances: [options.advances[0].id] } },
        NOW,
      )
      expect(await income()).toBe(before + 1_500)
    })
  })

  it('refuses money out, a debit not shared with that contact, a transfer carried past itself and a day other than the 1st', async () => {
    await withFixture(
      async ({ tx, owed, itemId, contactId, row, internet, refunds }) => {
        const refused = async (message: RegExp, values: object) => {
          await expect(
            tx.transaction(async (n) => {
              await n.insert(receivableAdvancesTable).values({
                contactId,
                recurringItemId: itemId,
                dueMonth: '2026-11-01',
                amountCents: 100,
                paidOn: '2026-10-30',
                ...values,
              })
              await n.execute(sql`set constraints all immediate`)
            }),
          ).rejects.toSatisfy((error: { message: string; cause?: unknown }) =>
            message.test(`${error.message} ${String(error.cause)}`),
          )
          await tx.execute(sql`set constraints all deferred`)
        }
        const out = await row('2026-10-30', -1_500, 'CB AUTRE', internet)
        await refused(/money in on an account/, { transactionId: out })
        const other = await owed.createContact({ name: 'Sam' })
        await refused(/shared with its contact/, { contactId: other.id })
        const small = await row('2026-10-30', 50, 'VIR CAMILLE', refunds)
        await refused(/past its transfer/, { transactionId: small })
        await refused(/receivable_advances_due_month_first_day/, {
          dueMonth: '2026-11-02',
        })
        await refused(/receivable_advances_amount_positive/, { amountCents: 0 })
      },
    )
  })
})
