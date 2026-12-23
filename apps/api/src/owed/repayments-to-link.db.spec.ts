import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  receivablesTable,
  repaymentsToLinkTable,
  transactionsTable,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import {
  keepRepaymentsToLink,
  repaymentsToLinkCount,
} from './repayments-to-link'

/**
 * The transfers kept for « Remboursements à lier » (#1374): kept, replaced
 * and counted, and the database's own rules on the table. Synthetic rows
 * only, each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-05T18:00:00Z')

interface Fixture {
  tx: Tx
  ownerId: string
  /** Money in on the owner's account, by booking date. */
  transfer: (bookingDate: string) => Promise<string>
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Repayments to link, kept for the reminder (#1374)',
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

    let rows = 0
    async function moneyIn(tx: Tx, bookingDate: string): Promise<string> {
      const [account] = await tx
        .insert(accountsTable)
        .values({ name: `Compte ${++rows}`, type: 'checking' })
        .returning({ id: accountsTable.id })
      const [row] = await tx
        .insert(transactionsTable)
        .values(
          await bankRows(tx, [
            {
              accountId: account.id,
              bookingDate,
              amountCents: 3_000,
              rawLabel: 'VIR SEPA PERSONNE FICTIVE',
              kind: 'income' as const,
              dedupeHash: `kept-${rows}`,
            },
          ]),
        )
        .returning({ id: transactionsTable.id })
      return row.id
    }

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          const ownerId = await asSpecOwner(tx)
          await fn({
            tx,
            ownerId,
            transfer: (bookingDate) => moneyIn(tx, bookingDate),
            refused: async (statement) => {
              try {
                await tx.transaction(async () => {
                  await statement()
                })
              } catch (error) {
                const cause = (error as { cause?: { message?: string } }).cause
                return cause?.message ?? (error as Error).message
              }
              throw new Error('expected the database to refuse it')
            },
          })
          throw ROLLBACK
        })
        .catch((error) => {
          if (error !== ROLLBACK) throw error
        })
    }

    const keptIds = async (tx: Tx) =>
      (
        await tx
          .select({ id: repaymentsToLinkTable.transactionId })
          .from(repaymentsToLinkTable)
      )
        .map((row) => row.id)
        .sort()

    it('keeps the list given, in place of the one before', () =>
      withFixture(async ({ tx, transfer }) => {
        const [first, second, third] = [
          await transfer('2026-12-01'),
          await transfer('2026-12-02'),
          await transfer('2026-12-03'),
        ]
        await keepRepaymentsToLink(tx, [first, second, first])
        expect(await keptIds(tx)).toEqual([first, second].sort())
        expect(await repaymentsToLinkCount(tx, NOW)).toBe(2)

        await keepRepaymentsToLink(tx, [second, third])
        expect(await keptIds(tx)).toEqual([second, third].sort())

        await keepRepaymentsToLink(tx, [])
        expect(await keptIds(tx)).toEqual([])
        expect(await repaymentsToLinkCount(tx, NOW)).toBe(0)
      }))

    it('counts neither a transfer linked since nor one too old', () =>
      withFixture(async ({ tx, transfer }) => {
        const recent = await transfer('2026-12-01')
        const taken = await transfer('2026-12-02')
        const old = await transfer('2026-10-01')
        await keepRepaymentsToLink(tx, [recent, taken, old])
        expect(await repaymentsToLinkCount(tx, NOW)).toBe(2)

        // The transfer becomes a debt's own row: linked to something.
        const [contact] = await tx
          .insert(schema.contactsTable)
          .values({ name: 'Camille Fictive' })
          .returning({ id: schema.contactsTable.id })
        await tx.insert(receivablesTable).values({
          direction: 'i_owe',
          transactionId: taken,
          contactId: contact.id,
          amountCents: 3_000,
        })
        expect(await repaymentsToLinkCount(tx, NOW)).toBe(1)
        // Still kept: the next reading of « À faire » drops it.
        expect(await keptIds(tx)).toHaveLength(3)
      }))

    it('a kept transfer goes with its transaction', () =>
      withFixture(async ({ tx, transfer }) => {
        const id = await transfer('2026-12-01')
        await keepRepaymentsToLink(tx, [id])
        await tx.delete(transactionsTable).where(eq(transactionsTable.id, id))
        expect(await keptIds(tx)).toEqual([])
      }))

    it('the database refuses a transfer kept twice', () =>
      withFixture(async ({ tx, transfer, refused }) => {
        const id = await transfer('2026-12-01')
        await tx.insert(repaymentsToLinkTable).values({ transactionId: id })
        expect(
          await refused(() =>
            tx.insert(repaymentsToLinkTable).values({ transactionId: id }),
          ),
        ).toContain('repayments_to_link_once')
      }))

    it("the database refuses another user's transaction", () =>
      withFixture(async ({ tx, ownerId, refused }) => {
        const [other] = await asTableOwner(tx, () =>
          tx
            .insert(usersTable)
            .values({
              email: 'spec-other@capi.test',
              name: 'Spec other',
              ...acceptedTerms(),
            })
            .returning({ id: usersTable.id }),
        )
        await setOwner(tx, other.id)
        const theirs = await moneyIn(tx, '2026-12-01')
        await setOwner(tx, ownerId)
        expect(
          await refused(() =>
            tx.insert(repaymentsToLinkTable).values({ transactionId: theirs }),
          ),
        ).toContain('repayments_to_link_transaction_id_owner_fk')
      }))
  },
)
