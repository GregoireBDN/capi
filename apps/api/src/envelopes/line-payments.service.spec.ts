import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  envelopeLinePaymentsTable,
  receivablesTable,
  contactsTable,
  transactionsTable,
} from '#/database/schema'
import { reattach } from '#/database/reattach'
import { bankRows } from '#/transactions/testing/bank-rows'
import { EnvelopesService } from './envelopes.service'
import { estimateOf } from './estimate'
import { LinePaymentsService } from './line-payments.service'

/** A new envelope as the API answers with it: the command, then the read (#976). */
async function created(
  envelopes: EnvelopesService,
  ...args: Parameters<EnvelopesService['create']>
) {
  return envelopes.detail(await envelopes.create(...args), args[1])
}

/**
 * What is already paid for an estimate line (#940 follow-up), against the
 * test database: every test runs in a rolled-back transaction. Synthetic
 * data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-11T10:00:00Z')

describe('estimate arithmetic', () => {
  it('sums what each line paid, and what the envelope’s money did not', () => {
    const lines = [
      { id: 'hut', label: 'Refuges', icon: null, amountCents: 39_500 },
      { id: 'car', label: 'Voiture', icon: null, amountCents: 21_500 },
    ]
    const payment = (
      lineId: string,
      paidCents: number,
      viaEnvelope: boolean,
    ) => ({
      lineId,
      transactionId: `${lineId}-${paidCents}`,
      label: 'ACOMPTE FICTIF',
      bookingDate: '2026-12-08',
      paidCents,
      viaEnvelope,
    })
    const estimate = estimateOf(lines, 1_000, [
      payment('hut', 14_050, false),
      payment('car', 5_000, true),
    ])
    expect(estimate).toMatchObject({
      marginCents: 6_100,
      totalCents: 67_100,
      paidCents: 19_050,
      paidOutsideCents: 14_050,
    })
    expect(estimate?.lines.map((l) => l.paidCents)).toEqual([14_050, 5_000])
  })
})

describe.skipIf(!process.env.DATABASE_URL)(
  'LinePaymentsService (database)',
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

    interface Fixture {
      tx: Tx
      envelopes: EnvelopesService
      payments: LinePaymentsService
      envelopeId: string
      hutLine: string
      carLine: string
      deposit: string
      salary: string
    }

    async function inRollback(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const database = { db: tx } as never
          const accounts = new AccountsService(database)
          const envelopes = new EnvelopesService(database, accounts)
          const payments = new LinePaymentsService(database)
          const [checking] = await tx
            .insert(accountsTable)
            .values({ name: 'Courant test', type: 'checking' })
            .returning({ id: accountsTable.id })
          const [trip, pay] = await tx
            .insert(categoriesTable)
            .values([
              { slug: 'line-test-trip', name: 'Voyage test', kind: 'expense' },
              { slug: 'line-test-pay', name: 'Salaire test', kind: 'income' },
            ])
            .returning({ id: categoriesTable.id })
          const [deposit, salary] = await tx
            .insert(transactionsTable)
            .values(
              await bankRows(tx, [
                {
                  accountId: checking.id,
                  bookingDate: '2026-12-08',
                  amountCents: -28_100,
                  kind: 'expense',
                  categoryId: trip.id,
                  rawLabel: 'ACOMPTE REFUGE FICTIF',
                  dedupeHash: 'line-test-1',
                },
                {
                  accountId: checking.id,
                  bookingDate: '2026-12-01',
                  amountCents: 200_000,
                  kind: 'income',
                  categoryId: pay.id,
                  rawLabel: 'SALAIRE FICTIF',
                  dedupeHash: 'line-test-2',
                },
              ]),
            )
            .returning({ id: transactionsTable.id })
          const envelope = await created(
            envelopes,
            {
              name: 'Montagne test',
              dueDate: '2027-07-01',
              estimate: {
                lines: [
                  { label: 'Refuges', amountCents: 39_500 },
                  { label: 'Voiture', amountCents: 21_500 },
                ],
                marginBp: 1_000,
              },
            },
            { now: NOW },
          )
          const [hutLine, carLine] = envelope.estimate!.lines
          await fn({
            tx,
            envelopes,
            payments,
            envelopeId: envelope.id,
            hutLine: hutLine.id,
            carLine: carLine.id,
            deposit: deposit.id,
            salary: salary.id,
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    it('shows an expense paid outside the envelope on its line and in the plan', async () => {
      await inRollback(async ({ tx, envelopes, payments, ...f }) => {
        // Half of the deposit is owed by a friend: the owner's part counts.
        const [friend] = await tx
          .insert(contactsTable)
          .values({ name: 'Ami test' })
          .returning({ id: contactsTable.id })
        await tx.insert(receivablesTable).values({
          transactionId: f.deposit,
          contactId: friend.id,
          direction: 'owed_to_me',
          amountCents: 14_050,
        })
        const before = await envelopes.detail(f.envelopeId, { now: NOW })
        await payments.link(f.envelopeId, {
          lineId: f.hutLine,
          transactionId: f.deposit,
        })
        const detail = await envelopes.detail(f.envelopeId)
        expect(detail.estimate).toMatchObject({
          paidCents: 14_050,
          paidOutsideCents: 14_050,
        })
        expect(detail.estimate?.lines[0]).toMatchObject({
          paidCents: 14_050,
          payments: [{ transactionId: f.deposit, viaEnvelope: false }],
        })
        // The envelope's own money did not move.
        expect(detail.totalCents).toBe(0)
        expect(detail.paidCents).toBe(0)
        expect(detail.plan.remainingCents).toBe(
          before.plan.remainingCents! - 14_050,
        )

        // It pays one line: linking it again moves it.
        await payments.link(f.envelopeId, {
          lineId: f.carLine,
          transactionId: f.deposit,
        })
        const moved = await envelopes.detail(f.envelopeId)
        expect(moved.estimate?.lines.map((l) => l.paidCents)).toEqual([
          0, 14_050,
        ])

        await payments.unlink(f.envelopeId, f.deposit)

        const unlinked = await envelopes.detail(f.envelopeId)
        expect(unlinked.estimate?.paidCents).toBe(0)
      })
    })

    it('keeps a line’s payments when the estimate is saved again', async () => {
      await inRollback(async ({ envelopes, payments, ...f }) => {
        await payments.link(f.envelopeId, {
          lineId: f.hutLine,
          transactionId: f.deposit,
        })
        // The web app sends ids; the MCP sends names only.
        await envelopes.setEstimate(f.envelopeId, {
          lines: [
            { id: f.carLine, label: 'Voiture', amountCents: 21_500 },
            { id: f.hutLine, label: 'Refuges et gîtes', amountCents: 40_000 },
          ],
          marginBp: 1_000,
        })
        const byId = await envelopes.detail(f.envelopeId)
        expect(byId.estimate?.lines[1]).toMatchObject({
          id: f.hutLine,
          paidCents: 14_050 * 2,
        })
        await envelopes.setEstimate(f.envelopeId, {
          lines: [{ label: 'Refuges et gîtes', amountCents: 40_000 }],
          marginBp: null,
        })
        const byName = await envelopes.detail(f.envelopeId)
        expect(byName.estimate?.lines).toMatchObject([
          { id: f.hutLine, paidCents: 28_100 },
        ])
        // A line left out goes with its links.
        await envelopes.setEstimate(f.envelopeId, {
          lines: [{ label: 'Autre', amountCents: 1_000 }],
          marginBp: null,
        })
        expect(
          await envelopes.detail(f.envelopeId, { now: NOW }),
        ).toMatchObject({ estimate: { paidCents: 0 } })
      })
    })

    it('refuses anything but an expense, and drops the link when it stops being one', async () => {
      await inRollback(async ({ tx, payments, ...f }) => {
        await expect(
          payments.link(f.envelopeId, {
            lineId: f.hutLine,
            transactionId: f.salary,
          }),
        ).rejects.toThrow('Only an expense')
        // The database says so too.
        await expect(
          tx.transaction((sp) =>
            sp
              .insert(envelopeLinePaymentsTable)
              .values({ lineId: f.hutLine, transactionId: f.salary }),
          ),
        ).rejects.toThrow()

        await payments.link(f.envelopeId, {
          lineId: f.hutLine,
          transactionId: f.deposit,
        })
        await tx
          .update(transactionsTable)
          .set({ kind: 'transfer', categoryId: null })
          .where(eq(transactionsTable.id, f.deposit))
        expect(
          await tx
            .select()
            .from(envelopeLinePaymentsTable)
            .where(eq(envelopeLinePaymentsTable.transactionId, f.deposit)),
        ).toEqual([])
      })
    })

    it('follows the bank row that replaces a manual expense', async () => {
      await inRollback(async ({ tx, payments, ...f }) => {
        await payments.link(f.envelopeId, {
          lineId: f.hutLine,
          transactionId: f.deposit,
        })
        const [bank] = await tx
          .insert(transactionsTable)
          .values(
            await bankRows(tx, {
              accountId: (
                await tx
                  .select({ a: transactionsTable.accountId })
                  .from(transactionsTable)
                  .where(eq(transactionsTable.id, f.deposit))
              )[0].a,
              bookingDate: '2026-12-09',
              amountCents: -28_100,
              kind: 'expense',
              rawLabel: 'VIR ACOMPTE FICTIF',
              dedupeHash: 'line-test-3',
            }),
          )
          .returning({ id: transactionsTable.id })
        await reattach(tx, f.deposit, bank.id)
        const [link] = await tx.select().from(envelopeLinePaymentsTable)
        expect(link).toMatchObject({
          lineId: f.hutLine,
          transactionId: bank.id,
        })
      })
    })
  },
)
