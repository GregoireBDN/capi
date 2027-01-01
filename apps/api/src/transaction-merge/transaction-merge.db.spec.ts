import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import {
  carsTable,
  categoriesTable,
  categorySharesTable,
  contactsTable,
  documentsTable,
  envelopeMovementsTable,
  envelopesTable,
  fuelFillCarsTable,
  fuelOdometerReadingsTable,
  fuelSharesTable,
  monthClosesTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { IntegrityService } from '#/integrity/integrity.service'
import { recurringShareHooks } from '#/owed'
import { OwedService } from '#/owed/owed.service'
import {
  DAY,
  type Fixture,
  withSubscription,
} from '#/recurring/testing/subscription-fixture'
import { bankRows } from '#/transactions/testing/bank-rows'
import { TransactionsService } from '#/transactions/transactions.service'
import { TransactionMergeService } from './transaction-merge.service'

/**
 * « Fusionner avec l'opération de la banque » against the migrated test
 * database: an expected charge left beside its bank row, merged by hand.
 * Every test runs in a transaction rolled back. Synthetic data only.
 */

/** Names nobody the match knows: only the owner can tell. */
const UNKNOWN = 'PRLV SEPA ANCIEN NOM INVENTE'
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' }

describe.skipIf(!process.env.DATABASE_URL)(
  'TransactionMergeService (database)',
  () => {
    let client: postgres.Sql
    let db: PostgresJsDatabase<typeof schema>

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })
    afterAll(async () => {
      await client.end()
    })

    interface Merging extends Fixture {
      merges: TransactionMergeService
      transactions: TransactionsService
      /** The expected charge left, and the bank row it is. */
      charge: string
      bank: string
      other: string
      addBank: (day: string, cents?: number, label?: string) => Promise<string>
      row: (id: string) => Promise<typeof transactionsTable.$inferSelect>
      share: (id: string, cents: number, repaid?: number) => Promise<string>
      findings: () => ReturnType<IntegrityService['check']>
    }

    const withDuplicate = (fn: (f: Merging) => Promise<void>) =>
      withSubscription(db, async (f) => {
        const { tx } = f
        const database = { db: tx } as never
        await f.recurring.createExpectedCharges(DAY)
        const [{ id: charge }] = await f.expected()
        let n = 0
        const addBank: Merging['addBank'] = async (
          bookingDate,
          amountCents = -1_099,
          rawLabel = UNKNOWN,
        ) => {
          const [row] = await tx
            .insert(transactionsTable)
            .values(
              await bankRows(tx, [
                {
                  accountId: f.accountId,
                  bookingDate,
                  amountCents,
                  rawLabel,
                  kind: 'expense' as const,
                  needsReview: true,
                  dedupeHash: `merge-spec-${n++}`,
                },
              ]),
            )
            .returning()
          return row.id
        }
        const [category] = await tx
          .insert(categoriesTable)
          .values({ slug: 'merge_other', name: 'Autre test', kind: 'expense' })
          .returning()
        const [person] = await tx
          .insert(contactsTable)
          .values({ name: 'Contact fictif' })
          .returning()
        const transactions = new TransactionsService(database)
        await fn({
          ...f,
          merges: new TransactionMergeService(database),
          transactions,
          charge,
          bank: await addBank('2026-12-07'),
          other: category.id,
          addBank,
          row: async (id) =>
            (
              await tx
                .select()
                .from(transactionsTable)
                .where(eq(transactionsTable.id, id))
            )[0],
          share: async (transactionId, amountCents, repaid = 0) => {
            const [share] = await tx
              .insert(receivablesTable)
              .values({
                direction: 'owed_to_me',
                transactionId,
                contactId: person.id,
                amountCents,
              })
              .returning()
            if (repaid > 0) {
              await tx.insert(receivablePaymentsTable).values({
                receivableId: share.id,
                amountCents: repaid,
                paidOn: '2026-12-08',
              })
            }
            return share.id
          },
          findings: () =>
            new IntegrityService(
              database,
              new AccountsService(database),
              transactions,
              new OwedService(database, f.recurring),
            ).check('2026-12', { now: new Date('2027-01-02T10:00:00Z') }),
        })
      })

    it('proposes the rows it may be, the likeliest first, and nothing else', async () => {
      await withDuplicate(async (f) => {
        const named = await f.addBank(
          '2026-12-10',
          -1_099,
          'PRLV SEPA STREAMFAKE 100000000000000000000000000001 ABONNEMENT',
        )
        await f.addBank('2026-12-11')
        await f.addBank('2026-12-06', -1_098)
        const moved = await f.addBank('2026-12-05')
        await f.tx
          .update(transactionsTable)
          .set({ kind: 'transfer' })
          .where(eq(transactionsTable.id, moved))
        const { expected, candidates } = await f.merges.candidates(f.charge)
        expect(expected).toMatchObject({
          id: f.charge,
          categoryName: 'Streaming test',
        })
        expect(candidates.map((c) => [c.id, c.sameMerchant])).toEqual([
          [named, true],
          [f.bank, false],
        ])
        await expect(f.merges.candidates(f.bank)).rejects.toMatchObject({
          status: 400,
        })
        await expect(f.merges.preview(f.charge, moved)).rejects.toMatchObject({
          status: 400,
        })
      })
    })

    it('keeps the bank row, counts the expense once and leaves the checks clean', async () => {
      await withDuplicate(async (f) => {
        const { tx } = f
        await f.addBank('2026-12-30', -500)
        const shareId = await f.share(f.charge, 300, 200)
        await tx
          .update(transactionsTable)
          .set({ note: 'Note fictive', isOneOff: true })
          .where(eq(transactionsTable.id, f.charge))
        const [receipt] = await tx
          .insert(documentsTable)
          .values({
            kind: 'receipt',
            transactionId: f.charge,
            sizeBytes: 10,
            title: 'dt:v1:fictif',
            contentHash: 'a'.repeat(64),
            fileKey: 'uk:v1:fictif',
          })
          .returning()
        const [envelope] = await tx
          .insert(envelopesTable)
          .values({ name: 'Cagnotte test' })
          .returning()
        await tx.insert(envelopeMovementsTable).values([
          {
            envelopeId: envelope.id,
            accountId: f.accountId,
            amountCents: 5_000,
            onDate: DAY,
            reason: 'start',
          },
          {
            envelopeId: envelope.id,
            accountId: f.accountId,
            amountCents: -500,
            onDate: DAY,
            reason: 'spend',
            transactionId: f.charge,
          },
        ])
        const left = (await f.findings()).findings.find(
          (x) => x.transactionId === f.charge,
        )
        expect(left?.merge?.candidates.map((c) => c.id)).toEqual([f.bank])

        const preview = await f.merges.preview(f.charge, f.bank)
        expect(preview).toMatchObject({ blockedBy: null, conflicts: [] })
        expect(
          preview.takes.map((t) => [
            t.field,
            t.values[0].text,
            t.values[0].amountCents,
          ]),
        ).toEqual([
          ['category', 'Streaming test', null],
          ['note', 'Note fictive', null],
          ['shares', 'Contact fictif', 300],
          ['subscription', expect.any(String), null],
          ['envelope', 'Cagnotte test', 500],
          ['receipt', null, null],
          ['one_off', null, null],
        ])
        expect(await f.row(f.charge)).toBeDefined()

        const merged = await f.merges.merge(f.charge, { transactionId: f.bank })
        expect(merged).toMatchObject({
          id: f.bank,
          bookingDate: '2026-12-07',
          amountCents: -1_099,
          rawLabel: UNKNOWN,
          manual: false,
          categoryId: f.category,
          needsReview: false,
          note: 'Note fictive',
          isOneOff: true,
          receiptId: receipt.id,
          envelopeId: envelope.id,
          envelopeAmountCents: 500,
          shares: [{ id: shareId, amountCents: 300, repaidCents: 200 }],
          recurringItem: { id: f.itemId },
        })
        expect(await f.expected()).toEqual([])
        // 10,99 € less the 3,00 € owed, and the other 5,00 €.
        const { expenseCents } = await f.transactions.summary(DECEMBER)
        expect(expenseCents).toBe(-1_299)
        expect(
          (await f.findings()).findings.filter(
            (x) => x.code === 'manual_not_reconciled',
          ),
        ).toEqual([])
        await expect(
          f.merges.merge(f.charge, { transactionId: f.bank }),
        ).rejects.toMatchObject({ status: 404 })
      })
    })

    it('takes the car and the odometer of a fuel fill (#1915)', async () => {
      await withDuplicate(async ({ tx, merges, charge, bank }) => {
        const [contact] = await tx.select().from(contactsTable)
        const [share] = await tx
          .insert(fuelSharesTable)
          .values({ contactId: contact.id, startsOn: '2026-12-01' })
          .returning()
        const [car] = await tx
          .insert(carsTable)
          .values({ shareId: share.id, name: 'Clio', driver: 'me' })
          .returning()
        const fill = { transactionId: charge, carId: car.id }
        await tx.insert(fuelFillCarsTable).values(fill)
        await tx
          .insert(fuelOdometerReadingsTable)
          .values({ ...fill, km: 10_000, readOn: DAY })

        await merges.merge(charge, { transactionId: bank })

        const moved = { transactionId: bank, carId: car.id }
        expect(await tx.select().from(fuelFillCarsTable)).toMatchObject([moved])
        expect(await tx.select().from(fuelOdometerReadingsTable)).toMatchObject(
          [{ ...moved, km: 10_000, readOn: '2026-12-07' }],
        )
      })
    })

    it('is never created again, and the next month is still followed', async () => {
      await withDuplicate(async (f) => {
        await f.merges.merge(f.charge, { transactionId: f.bank })
        await f.recurring.detect('2026-12-12')
        expect(await f.expected()).toEqual([])
        const [item] = await f.recurring.list('confirmed', '2026-12-12')
        expect(item).toMatchObject({ id: f.itemId, lastSeenDate: '2026-12-07' })
        await f.recurring.createExpectedCharges('2027-01-08')
        const january = await f.expected()
        expect(january).toHaveLength(1)
        expect(january[0].bookingDate.slice(0, 7)).toBe('2027-01')
      })
    })

    it('asks about values that differ, and keeps the one chosen', async () => {
      for (const keep of ['expected', 'bank'] as const) {
        await withDuplicate(async (f) => {
          await f.tx
            .update(transactionsTable)
            .set({
              categoryId: f.other,
              note: 'De la banque',
              needsReview: false,
            })
            .where(eq(transactionsTable.id, f.bank))
          await f.tx
            .update(transactionsTable)
            .set({ note: 'Du prévu' })
            .where(eq(transactionsTable.id, f.charge))
          await f.share(f.charge, 300)
          await f.share(f.bank, 400)
          const { conflicts } = await f.merges.preview(f.charge, f.bank)
          expect(
            conflicts.map((c) => [c.field, c.expected[0].text, c.bank[0].text]),
          ).toEqual([
            ['category', 'Streaming test', 'Autre test'],
            ['note', 'Du prévu', 'De la banque'],
            ['shares', 'Contact fictif', 'Contact fictif'],
          ])
          const before = await f.row(f.bank)
          await expect(
            f.merges.merge(f.charge, {
              transactionId: f.bank,
              choices: [{ field: 'note', keep }],
            }),
          ).rejects.toMatchObject({ status: 409 })
          expect(await f.row(f.bank)).toEqual(before)
          expect(await f.expected()).toHaveLength(1)

          const merged = await f.merges.merge(f.charge, {
            transactionId: f.bank,
            choices: conflicts.map(({ field }) => ({ field, keep })),
          })
          const kept = keep === 'expected'
          expect(merged).toMatchObject({
            categoryId: kept ? f.category : f.other,
            note: kept ? 'Du prévu' : 'De la banque',
            shares: [{ amountCents: kept ? 300 : 400 }],
          })
          expect(merged.shares).toHaveLength(1)
        })
      }
    })

    it('a share already repaid wins over one that is not; two repaid refuse', async () => {
      await withDuplicate(async (f) => {
        await f.share(f.charge, 300, 300)
        const own = await f.share(f.bank, 400)
        const preview = await f.merges.preview(f.charge, f.bank)
        expect(preview.conflicts).toEqual([])
        await f.tx.insert(receivablePaymentsTable).values({
          receivableId: own,
          amountCents: 100,
          paidOn: '2026-12-08',
        })
        expect(await f.merges.preview(f.charge, f.bank)).toMatchObject({
          blockedBy: 'both_settled',
        })
        await expect(
          f.merges.merge(f.charge, { transactionId: f.bank }),
        ).rejects.toMatchObject({ status: 409 })
        await f.tx
          .delete(receivablePaymentsTable)
          .where(eq(receivablePaymentsTable.receivableId, own))
        const merged = await f.merges.merge(f.charge, { transactionId: f.bank })
        expect(merged.shares).toMatchObject([
          { amountCents: 300, repaidCents: 300 },
        ])
      })
    })

    it('a split and the share on one of its parts move together', async () => {
      await withDuplicate(async (f) => {
        const parts = await f.tx
          .insert(transactionSplitsTable)
          .values([
            {
              transactionId: f.charge,
              categoryId: f.category,
              amountCents: -700,
              position: 0,
            },
            {
              transactionId: f.charge,
              categoryId: f.other,
              amountCents: -399,
              position: 1,
            },
          ])
          .returning()
        const shareId = await f.share(f.charge, 100)
        await f.tx
          .update(receivablesTable)
          .set({ splitId: parts[1].id })
          .where(eq(receivablesTable.id, shareId))
          .catch(() => undefined)
        await f.tx
          .update(transactionsTable)
          .set({ categoryId: f.other, needsReview: false })
          .where(eq(transactionsTable.id, f.bank))
        const preview = await f.merges.preview(f.charge, f.bank)
        expect(preview.conflicts).toEqual([])
        expect(preview.takes[0].values.map((v) => v.amountCents)).toEqual([
          700, 399,
        ])
        const merged = await f.merges.merge(f.charge, { transactionId: f.bank })
        expect(merged.splits.map((p) => p.amountCents)).toEqual([-700, -399])
        expect(merged.shares).toMatchObject([
          { id: shareId, splitId: parts[1].id },
        ])
      })
    })

    /** The bank row filed in the charge's category, shared at 40 %. */
    const shareCategory = async (f: Merging, forMe = false) => {
      const [person] = await f.tx
        .insert(contactsTable)
        .values({ name: 'Autre contact fictif' })
        .returning()
      await f.tx
        .update(transactionsTable)
        .set({ categoryId: f.category, needsReview: false })
        .where(eq(transactionsTable.id, f.bank))
      if (forMe) {
        await f.tx
          .update(transactionsTable)
          .set({ sharingByHand: true })
          .where(eq(transactionsTable.id, f.charge))
      }
      await f.tx.insert(categorySharesTable).values({
        categoryId: f.category,
        contactId: person.id,
        bps: 4_000,
        startsOn: '2026-12-01',
      })
      await recurringShareHooks.applyShares(f.tx)
    }
    const sharesIn = (f: Merging) =>
      f.tx
        .select({
          on: receivablesTable.transactionId,
          cents: receivablesTable.amountCents,
        })
        .from(receivablesTable)

    it('in a shared category, keeps one share, and « Juste pour moi » when said', async () => {
      for (const forMe of [false, true]) {
        await withDuplicate(async (f) => {
          await shareCategory(f, forMe)
          expect(await sharesIn(f)).toHaveLength(forMe ? 1 : 2)
          const merged = await f.merges.merge(f.charge, {
            transactionId: f.bank,
          })
          expect(merged.justForMe).toBe(forMe)
          expect(await sharesIn(f)).toEqual(
            forMe ? [] : [{ on: f.bank, cents: 440 }],
          )
        })
      }
    })

    it('a bank row of a shared category joins the series with one share', async () => {
      await withDuplicate(async (f) => {
        await shareCategory(f)
        await f.recurring.attachCharges(f.itemId, { transactionIds: [f.bank] })
        expect(await f.expected()).toEqual([])
        expect(await sharesIn(f)).toEqual([{ on: f.bank, cents: 440 }])
      })
    })

    it('refuses once the month is closed', async () => {
      await withDuplicate(async (f) => {
        await f.tx.insert(monthClosesTable).values({
          month: '2026-12',
          closedAt: new Date('2027-01-02T10:00:00Z'),
          report: {} as never,
          reportVersion: 2,
        })
        expect(await f.merges.preview(f.charge, f.bank)).toMatchObject({
          blockedBy: 'month_closed',
        })
        await expect(
          f.merges.merge(f.charge, { transactionId: f.bank }),
        ).rejects.toMatchObject({ status: 409 })
        expect(await f.expected()).toHaveLength(1)
      })
    })

    it('a subscription added by hand takes the bank’s words', async () => {
      await withDuplicate(async (f) => {
        await f.tx
          .update(recurringItemsTable)
          .set({ awaitingBankRow: true })
          .where(eq(recurringItemsTable.id, f.itemId))
        await f.merges.merge(f.charge, { transactionId: f.bank })
        const [item] = await f.tx
          .select()
          .from(recurringItemsTable)
          .where(eq(recurringItemsTable.id, f.itemId))
        expect(item).toMatchObject({ awaitingBankRow: false })
        expect(item.merchantKey).toContain('ANCIEN NOM')
      })
    })
  },
)
