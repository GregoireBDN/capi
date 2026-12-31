import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import { AfterImportHooks } from '#/common/hooks/after-import'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorizationRulesTable,
  contactsTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { seriesMerchantKey } from '#/recurring'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import { cicCsv, withBalances } from '#/imports/testing/cic-csv-fixture'
import { TransactionEditService } from '#/transaction-edit/transaction-edit.service'
import type { ImportRowEditDto } from './dto/row-edit.dto'
import { ImportsService } from './imports.service'

/**
 * What the owner says of the rows before confirming (#1833), against the
 * migrated test database. Every test runs in a transaction that is rolled
 * back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

const RESTAURANT =
  'PAIEMENT CB 0310 VILLE-EXEMPLE RESTAURANT FICTIF CARTE 1234 ABCD'
const MUSIC = 'PRLV SEPA MUSIQUE FICTIVE'
const FRIEND = 'VIR INST CAMILLE EXEMPLE'
const SAVINGS = 'VIR SEPA EPARGNE EXEMPLE'

/** The rows of the file, newest first as the bank writes them. */
const ROWS = [
  { date: '2026-10-08', amountCents: -20_000, label: SAVINGS },
  { date: '2026-10-06', amountCents: 3_200, label: FRIEND },
  { date: '2026-10-05', amountCents: -1_199, label: MUSIC },
  { date: '2026-10-03', amountCents: -6_400, label: RESTAURANT },
]

/** The import service, with the transaction editor its module registers. */
function importsOn(tx: Tx): ImportsService {
  const database = { db: tx } as never
  const hooks = new AfterImportHooks()
  const edits = new TransactionEditService(database)
  hooks.editRowsWith((inner, id, edit) =>
    edits.applyWithin(inner as Tx, { id, dto: edit }),
  )
  return new ImportsService(
    database,
    new CategorizationRulesService(database),
    new ImportProfilesService(database),
    undefined,
    undefined,
    undefined,
    hooks,
  )
}

interface Fixture {
  tx: Tx
  imports: ImportsService
  accountId: string
  savingsId: string
  outings: string
  moves: string
  contactId: string
  importId: string
  /** The index of the row with this label. */
  at: (label: string) => number
  commit: (rowEdits: ImportRowEditDto[]) => Promise<unknown>
  stored: (label: string) => Promise<typeof transactionsTable.$inferSelect>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Import row edits (database)',
  () => {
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
          await tx.delete(categorizationRulesTable)
          const [account, savings] = await tx
            .insert(accountsTable)
            .values([
              { name: 'Edits checking', type: 'checking' },
              { name: 'Edits savings', type: 'savings' },
            ])
            .returning()
          const [outings, moves] = await tx
            .insert(categoriesTable)
            .values([
              { slug: 'edits_outings', name: 'Sorties', kind: 'expense' },
              { slug: 'edits_moves', name: 'Entre comptes', kind: 'transfer' },
            ])
            .returning()
          const [contact] = await tx
            .insert(contactsTable)
            .values({ name: 'Camille' })
            .returning()
          const imports = importsOn(tx)
          const previewed = await imports.preview({
            accountId: account.id,
            fileName: 'export.csv',
            buffer: cicCsv(withBalances(100_000, ROWS)),
          })
          await fn({
            tx,
            imports,
            accountId: account.id,
            savingsId: savings.id,
            outings: outings.id,
            moves: moves.id,
            contactId: contact.id,
            importId: previewed.id,
            at: (label) =>
              previewed.preview!.rows.find((row) => row.rawLabel === label)!
                .index,
            commit: (rowEdits) => imports.commit(previewed.id, { rowEdits }),
            stored: async (label) => {
              const rows = await tx
                .select()
                .from(transactionsTable)
                .where(eq(transactionsTable.accountId, account.id))
              return rows.find((row) => row.rawLabel === label)!
            },
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    it('follows a charge as a subscription', async () => {
      await withFixture(async ({ tx, at, commit, stored }) => {
        await commit([{ rowIndex: at(MUSIC), recurringCadence: 'monthly' }])
        expect((await stored(MUSIC)).amountCents).toBe(-1_199)
        const items = await tx.select().from(recurringItemsTable)
        expect(items).toEqual([
          expect.objectContaining({
            status: 'confirmed',
            cadence: 'monthly',
            isSubscription: true,
            typicalAmountCents: 1_199,
          }),
        ])
      })
    })

    it('shares an expense and links its repayment of the same file', async () => {
      await withFixture(
        async ({ tx, at, commit, stored, outings, contactId }) => {
          // The repayment comes first, as in the file.
          await commit([
            {
              rowIndex: at(FRIEND),
              repaysRows: [
                { rowIndex: at(RESTAURANT), contactId, amountCents: 3_200 },
              ],
            },
            {
              rowIndex: at(RESTAURANT),
              changes: { categoryId: outings },
              shares: { shares: [{ contactId, amountCents: 3_200 }] },
            },
          ])
          const restaurant = await stored(RESTAURANT)
          const [share] = await tx
            .select()
            .from(receivablesTable)
            .where(eq(receivablesTable.transactionId, restaurant.id))
          expect(share).toMatchObject({
            contactId,
            amountCents: 3_200,
            direction: 'owed_to_me',
          })
          const [payment] = await tx
            .select()
            .from(receivablePaymentsTable)
            .where(eq(receivablePaymentsTable.receivableId, share.id))
          expect(payment).toMatchObject({
            transactionId: (await stored(FRIEND)).id,
            amountCents: 3_200,
          })
        },
      )
    })

    it('links a repayment of an expense already stored', async () => {
      await withFixture(
        async ({ tx, at, commit, stored, accountId, contactId }) => {
          const [earlier] = await tx
            .insert(transactionsTable)
            .values({
              accountId,
              bookingDate: '2026-09-20',
              amountCents: -6_400,
              rawLabel: 'CONCERT FICTIF',
              kind: 'expense',
              manual: true,
              dedupeHash: `manual:${randomUUID()}`,
            })
            .returning()
          const [owed] = await tx
            .insert(receivablesTable)
            .values({
              direction: 'owed_to_me',
              transactionId: earlier.id,
              contactId,
              amountCents: 3_200,
            })
            .returning()
          await commit([
            {
              rowIndex: at(FRIEND),
              repays: [{ receivableId: owed.id, amountCents: 3_200 }],
            },
          ])
          const [payment] = await tx
            .select()
            .from(receivablePaymentsTable)
            .where(eq(receivablePaymentsTable.receivableId, owed.id))
          expect(payment.transactionId).toBe((await stored(FRIEND)).id)
        },
      )
    })

    it('names the other account of a transfer, and a one-off', async () => {
      await withFixture(
        async ({ at, commit, stored, moves, savingsId, outings }) => {
          await commit([
            {
              rowIndex: at(SAVINGS),
              changes: { categoryId: moves, counterpartAccountId: savingsId },
            },
            {
              rowIndex: at(RESTAURANT),
              changes: { categoryId: outings, isOneOff: true },
            },
          ])
          expect(await stored(SAVINGS)).toMatchObject({
            kind: 'transfer',
            counterpartAccountId: savingsId,
          })
          expect(await stored(RESTAURANT)).toMatchObject({
            categoryId: outings,
            isOneOff: true,
          })
        },
      )
    })

    it('writes no row when one edit is refused', async () => {
      await withFixture(async ({ tx, at, imports, importId, accountId }) => {
        const commit = tx.transaction((inner) =>
          importsOn(inner).commit(importId, {
            // Money in is never a subscription.
            rowEdits: [{ rowIndex: at(FRIEND), recurringCadence: 'monthly' }],
          }),
        )
        await expect(commit).rejects.toThrow('Only an expense can be followed')
        const rows = await tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.accountId, accountId))
        expect(rows).toEqual([])
        expect((await imports.findOne(importId)).status).toBe('pending')
      })
    })

    it('guesses the repayment of a contact, by their bank words and the exact sum', async () => {
      await withFixture(
        async ({ tx, at, imports, importId, accountId, contactId }) => {
          const [earlier] = await tx
            .insert(transactionsTable)
            .values({
              accountId,
              bookingDate: '2026-09-20',
              amountCents: -6_400,
              rawLabel: 'CONCERT FICTIF',
              merchant: 'Concert Fictif',
              kind: 'expense',
              manual: true,
              dedupeHash: `manual:${randomUUID()}`,
            })
            .returning()
          const [owed] = await tx
            .insert(receivablesTable)
            .values({
              direction: 'owed_to_me',
              transactionId: earlier.id,
              contactId,
              amountCents: 3_200,
            })
            .returning()
          const guess = async () =>
            (await imports.findOne(importId)).preview!.rows.find(
              ({ index }) => index === at(FRIEND),
            )!.guess
          // Nothing says yet that the label is Camille's.
          expect(await guess()).toBeNull()
          await tx
            .update(contactsTable)
            .set({ matchLabels: ['camille exemple'] })
            .where(eq(contactsTable.id, contactId))
          expect(await guess()).toEqual({
            repayment: {
              contactId,
              contactName: 'Camille',
              links: [
                {
                  receivableId: owed.id,
                  amountCents: 3_200,
                  label: 'Concert Fictif',
                },
              ],
            },
            subscription: null,
          })
          // Another amount than what is owed is not guessed.
          await tx
            .update(receivablesTable)
            .set({ amountCents: 3_000 })
            .where(eq(receivablesTable.id, owed.id))
          expect(await guess()).toBeNull()
        },
      )
    })

    it('guesses a subscription paid a month before, until it is answered', async () => {
      await withFixture(async ({ tx, at, imports, importId, accountId }) => {
        const guess = async () =>
          (await imports.findOne(importId)).preview!.rows.find(
            ({ index }) => index === at(MUSIC),
          )!.guess
        expect(await guess()).toBeNull()
        await tx.insert(transactionsTable).values({
          accountId,
          bookingDate: '2026-09-05',
          amountCents: -1_199,
          rawLabel: MUSIC,
          kind: 'expense',
          manual: true,
          dedupeHash: `manual:${randomUUID()}`,
        })
        expect(await guess()).toEqual({
          repayment: null,
          subscription: 'monthly',
        })
        const [item] = await tx
          .insert(recurringItemsTable)
          .values({
            accountId,
            merchantKey: seriesMerchantKey(MUSIC, -1_199)!,
            name: 'Musique Fictive',
            direction: 'debit',
            cadence: 'monthly',
            amountType: 'fixed',
            typicalAmountCents: 1_199,
            amountCents: 1_199,
            isFixedCost: true,
            isSubscription: true,
            confidence: 0.9,
            lastSeenDate: '2026-09-05',
            status: 'suggested',
          })
          .returning()
        // Detected, still waiting for an answer.
        expect((await guess())?.subscription).toBe('monthly')
        await tx
          .update(recurringItemsTable)
          .set({ status: 'dismissed' })
          .where(eq(recurringItemsTable.id, item.id))
        expect(await guess()).toBeNull()
      })
    })

    it('declares a subscription paid once a year', async () => {
      await withFixture(async ({ tx, at, commit, outings }) => {
        await commit([
          {
            rowIndex: at(RESTAURANT),
            changes: { categoryId: outings },
            prepaidTermMonths: 12,
          },
        ])
        expect(await tx.select().from(recurringItemsTable)).toEqual([
          expect.objectContaining({ status: 'confirmed', termMonths: 12 }),
        ])
      })
    })

    it('refuses an unknown row, a row twice and a share that is not there', async () => {
      await withFixture(async ({ commit }) => {
        await expect(commit([{ rowIndex: 99 }])).rejects.toThrow(
          'rowEdits: row 99 does not exist',
        )
      })
      await withFixture(async ({ at, commit }) => {
        await expect(
          commit([{ rowIndex: at(MUSIC) }, { rowIndex: at(MUSIC) }]),
        ).rejects.toThrow('is listed twice')
      })
      await withFixture(async ({ at, commit, contactId }) => {
        await expect(
          commit([
            {
              rowIndex: at(FRIEND),
              repaysRows: [
                { rowIndex: at(RESTAURANT), contactId, amountCents: 3_200 },
              ],
            },
          ]),
        ).rejects.toThrow('is not shared with this person')
      })
    })
  },
)
