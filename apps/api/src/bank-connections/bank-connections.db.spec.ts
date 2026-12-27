import '#/load-env'
import {
  BadGatewayException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DAY_MS, HOUR_MS } from '#/common/durations'
import type { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  bankConnectionAccountsTable,
  bankConnectionsTable,
  transactionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { BankConnectorError } from './bank-connector'
import { BankConnectionsService } from './bank-connections.service'
import { BankFeedsService } from './bank-feeds.service'
import { connectedAccount, FakeBank, fakeConsents } from './testing/fake-bank'

/**
 * Bank connections (#1312) on the test database, their providers played in
 * memory. Synthetic data only, each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-23T12:00:00Z')

describe.skipIf(!process.env.DATABASE_URL)('Bank connections (#1312)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(async () => {
    await client.end()
  })

  async function fixture(tx: Tx, onlyFor: string | null = null) {
    const userId = await asSpecOwner(tx)
    const free = new FakeBank('free_one')
    const paid = new FakeBank('paid_one')
    const database = { db: tx } as unknown as DatabaseService
    const { providers, consents } = fakeConsents(
      database,
      [free, paid],
      onlyFor,
    )
    const service = new BankConnectionsService(database, providers, consents)
    const feeds = new BankFeedsService(database)
    const [account] = await tx
      .insert(accountsTable)
      .values({ name: 'Compte fictif', type: 'checking' })
      .returning({ id: accountsTable.id })
    const start = (bank: FakeBank, now = NOW) =>
      service.start(
        userId,
        {
          provider: bank.provider,
          bankName: 'Banque fictive',
          bankCountry: 'FR',
        },
        now,
      )
    const answer = async (bank: FakeBank, now = NOW) => {
      const { state } = bank.asked!
      const id = await service.finish(userId, { state, code: 'code' }, now)
      return service.read(userId, id, now)
    }
    const connect = async (bank: FakeBank) => {
      await start(bank)
      return answer(bank)
    }
    return {
      tx,
      userId,
      free,
      paid,
      service,
      feeds,
      consents,
      accountId: account.id,
      start,
      answer,
      connect,
    }
  }
  type Fixture = Awaited<ReturnType<typeof fixture>>

  async function run(
    fn: (f: Fixture) => Promise<void>,
    onlyFor: string | null = null,
  ) {
    await db
      .transaction(async (tx) => {
        await fn(await fixture(tx, onlyFor))
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** The constraint that refuses `write`, in a savepoint. */
  async function refusedBy(tx: Tx, write: (tx: Tx) => Promise<unknown>) {
    const error: unknown = await tx.transaction(write).catch((e: unknown) => e)
    return (error as { cause?: { constraint_name?: string } }).cause
      ?.constraint_name
  }

  describe('consents', () => {
    it('are asked for, then kept with their accounts, their references encrypted', () =>
      run(async (f) => {
        expect(await f.start(f.free)).toEqual({
          url: 'https://free_one.test/consent',
        })
        expect(f.free.asked!.redirectUrl).toMatch(/\/import\/bank$/)
        expect(f.free.asked!.validUntil).toEqual(
          new Date(NOW.getTime() + 180 * DAY_MS),
        )
        const [pending] = (await f.service.list(f.userId, NOW)).connections
        expect(pending).toMatchObject({ state: 'pending', accounts: [] })

        const connection = await f.answer(f.free)
        expect(connection).toMatchObject({
          id: pending.id,
          state: 'active',
          accounts: [{ kind: 'checking', currency: 'EUR', accountId: null }],
        })
        expect(JSON.stringify(connection)).not.toMatch(
          /ref-1|stable-1|consent-/,
        )
        const [stored] = await f.tx.execute<Record<string, string>>(sql`
          select c.consent_ref, a.account_ref, a.stable_ref
            from bank_connections c
            join bank_connection_accounts a on a.connection_id = c.id`)
        for (const value of Object.values(stored)) {
          expect(value).toMatch(/^enc:v1:/)
        }
      }))

    it('are answered once, in time, with the state asked for', () =>
      run(async (f) => {
        await f.start(f.free)
        await expect(
          f.service.finish(f.userId, { state: 'other', code: 'code' }, NOW),
        ).rejects.toThrow(NotFoundException)
        const late = new Date(NOW.getTime() + HOUR_MS)
        await expect(f.answer(f.free, late)).rejects.toThrow(NotFoundException)
        await f.answer(f.free)
        await expect(f.answer(f.free)).rejects.toThrow(NotFoundException)
      }))

    it('never answered are forgotten at the next one', () =>
      run(async (f) => {
        await f.start(f.free)
        await f.start(f.free, new Date(NOW.getTime() + HOUR_MS))
        expect(await f.tx.select().from(bankConnectionsTable)).toHaveLength(1)
      }))

    it('asked from the phone app, are marked in their state and kept the same way', () =>
      run(async (f) => {
        const bank = {
          provider: f.free.provider,
          bankName: 'Banque fictive',
          bankCountry: 'FR',
        }
        await f.service.start(f.userId, { ...bank, returnTo: 'app' }, NOW)
        expect(f.free.asked!.state).toMatch(/^app\.[\w-]{43}$/)
        // The mark is no column: nothing but the bank is stored.
        const connection = await f.answer(f.free)
        expect(connection).toMatchObject({
          state: 'active',
          bankName: bank.bankName,
        })

        await f.service.renew(f.userId, connection.id, {
          now: NOW,
          returnTo: 'app',
        })
        expect(f.free.asked!.state).toMatch(/^app\./)
        expect((await f.answer(f.free)).id).toBe(connection.id)

        await f.service.start(f.userId, { ...bank, returnTo: 'web' }, NOW)
        expect(f.free.asked!.state).toMatch(/^[\w-]{43}$/)
      }))

    it('keep the feed when renewed, and end the one replaced', () =>
      run(async (f) => {
        const { id, accounts } = await f.connect(f.free)
        await f.feeds.set(id, accounts[0].id, f.accountId)
        await f.tx
          .update(bankConnectionAccountsTable)
          .set({ lastReadOn: '2026-12-20' })

        await f.service.renew(f.userId, id, { now: NOW })
        // Until the bank answers, nothing changes.
        const [before] = (await f.service.list(f.userId, NOW)).connections
        expect(before.state).toBe('active')
        f.free.accounts = [
          connectedAccount({ ref: 'ref-2' }),
          connectedAccount({ ref: 'ref-3', stableRef: 'stable-2' }),
        ]
        const renewed = await f.answer(f.free)

        expect(renewed.id).toBe(id)
        expect(renewed.accounts).toHaveLength(2)
        const kept = renewed.accounts.find((a) => a.id === accounts[0].id)
        expect(kept).toMatchObject({
          accountId: f.accountId,
          lastReadOn: '2026-12-20',
        })
        const [row] = await f.tx
          .select()
          .from(bankConnectionAccountsTable)
          .where(eq(bankConnectionAccountsTable.id, accounts[0].id))
        expect(row.accountRef).toBe('ref-2')
        expect(f.free.ended).toEqual(['free_one-consent-1'])
      }))

    it('feed nothing by guess when the provider cannot tell the account', () =>
      run(async (f) => {
        f.free.accounts = [connectedAccount({ stableRef: null })]
        const { id, accounts } = await f.connect(f.free)
        await f.feeds.set(id, accounts[0].id, f.accountId)
        await f.service.renew(f.userId, id, { now: NOW })
        const renewed = await f.answer(f.free)
        expect(renewed.accounts).toMatchObject([{ accountId: null }])
      }))

    it('read as ended once their day has passed', () =>
      run(async (f) => {
        const { id } = await f.connect(f.free)
        const after = new Date(NOW.getTime() + 180 * DAY_MS)
        const [connection] = (await f.service.list(f.userId, after)).connections
        expect(connection.state).toBe('ended')
        expect(await f.consents.openOf(f.userId, after)).toEqual([])
        expect(await f.service.end(id, after)).toEqual({ consentEnded: true })
        expect(f.free.ended).toEqual([])
      }))

    it('are for the one user the provider may serve', () =>
      run(async (f) => {
        expect((await f.service.list(f.userId)).available).toBe(false)
        expect(await f.service.banks(f.userId)).toEqual([])
        await expect(f.start(f.free)).rejects.toThrow(NotFoundException)
      }, 'someone-else@capi.test'))

    it('say so when the provider fails, never a 500', () =>
      run(async (f) => {
        f.free.failure = new BankConnectorError('unavailable')
        await expect(f.start(f.free)).rejects.toThrow(
          ServiceUnavailableException,
        )
        f.free.failure = new BankConnectorError('refused')
        await expect(f.start(f.free)).rejects.toThrow(BadGatewayException)
      }))
  })

  describe('ending a connection', () => {
    it('ends the consent and leaves what was imported', () =>
      run(async (f) => {
        const { id, accounts } = await f.connect(f.free)
        await f.feeds.set(id, accounts[0].id, f.accountId)
        expect(await f.service.end(id, NOW)).toEqual({ consentEnded: true })
        expect(f.free.ended).toEqual(['free_one-consent-1'])
        expect(await f.tx.select().from(bankConnectionAccountsTable)).toEqual(
          [],
        )
        expect(await f.tx.select().from(accountsTable)).toHaveLength(1)
      }))

    it('keeps it when the provider does not answer, forgets it when it refuses', () =>
      run(async (f) => {
        const { id } = await f.connect(f.free)
        f.free.failure = new BankConnectorError('unavailable')
        await expect(f.service.end(id, NOW)).rejects.toThrow(
          ServiceUnavailableException,
        )
        expect(await f.tx.select().from(bankConnectionsTable)).toHaveLength(1)
        f.free.failure = new BankConnectorError('refused')
        expect(await f.service.end(id, NOW)).toEqual({ consentEnded: false })
        expect(await f.tx.select().from(bankConnectionsTable)).toEqual([])
      }))
  })

  describe('feeds', () => {
    it('move from one provider to the other, the transactions untouched', () =>
      run(async (f) => {
        const first = await f.connect(f.free)
        const second = await f.connect(f.paid)
        await f.feeds.set(first.id, first.accounts[0].id, f.accountId)
        await f.tx
          .update(bankConnectionAccountsTable)
          .set({ lastReadOn: '2026-12-20' })
          .where(eq(bankConnectionAccountsTable.id, first.accounts[0].id))
        await f.tx.insert(transactionsTable).values({
          accountId: f.accountId,
          bookingDate: '2026-12-19',
          amountCents: -1250,
          rawLabel: 'ACHAT FICTIF',
          dedupeHash: `manual:${crypto.randomUUID()}`,
          kind: 'expense',
          manual: true,
        })
        const before = await f.tx.select().from(transactionsTable)

        await f.feeds.set(second.id, second.accounts[0].id, f.accountId)

        const list = await f.service.list(f.userId, NOW)
        // Both were made in the test's one transaction, at the same instant.
        const connections = [first.id, second.id].map(
          (id) => list.connections.find((c) => c.id === id)!,
        )
        expect(connections.map((c) => [c.provider, c.state])).toEqual([
          ['free_one', 'active'],
          ['paid_one', 'active'],
        ])
        expect(connections.flatMap((c) => c.accounts)).toMatchObject([
          { accountId: null, lastReadOn: null },
          { accountId: f.accountId, lastReadOn: '2026-12-20' },
        ])
        await f.service.end(first.id, NOW)
        expect(await f.tx.select().from(transactionsTable)).toEqual(before)
      }))

    it('stop when asked, and with the account', () =>
      run(async (f) => {
        const { id, accounts } = await f.connect(f.free)
        const feed = async () =>
          (await f.tx.select().from(bankConnectionAccountsTable))[0]
        await f.feeds.set(id, accounts[0].id, f.accountId)
        await f.feeds.set(id, accounts[0].id, null)
        expect((await feed()).accountId).toBeNull()

        await f.feeds.set(id, accounts[0].id, f.accountId)
        await f.tx
          .update(bankConnectionAccountsTable)
          .set({ lastReadOn: '2026-12-20' })
        await f.tx
          .delete(accountsTable)
          .where(eq(accountsTable.id, f.accountId))
        expect(await feed()).toMatchObject({
          accountId: null,
          lastReadOn: null,
        })
      }))

    it('stop when the account turns « Solde seul »', () =>
      run(async (f) => {
        const { id, accounts } = await f.connect(f.free)
        await f.feeds.set(id, accounts[0].id, f.accountId)
        await f.tx.update(accountsTable).set({ balanceOnly: true })
        const [feed] = await f.tx.select().from(bankConnectionAccountsTable)
        expect(feed.accountId).toBeNull()
      }))

    it('are refused to an account that takes no import, or not in euros', () =>
      run(async (f) => {
        const { id, accounts } = await f.connect(f.free)
        const [card] = await f.tx
          .insert(accountsTable)
          .values({ name: 'Titres fictifs', type: 'meal_voucher' })
          .returning({ id: accountsTable.id })
        await expect(f.feeds.set(id, accounts[0].id, card.id)).rejects.toThrow(
          ConflictException,
        )
        await expect(
          f.feeds.set(id, accounts[0].id, crypto.randomUUID()),
        ).rejects.toThrow(NotFoundException)
        await f.tx.update(bankConnectionAccountsTable).set({ currency: 'USD' })
        await expect(
          f.feeds.set(id, accounts[0].id, f.accountId),
        ).rejects.toThrow(ConflictException)
      }))
  })

  describe('the database refuses', () => {
    it('two feeds for one account', () =>
      run(async (f) => {
        await f.connect(f.free)
        await f.connect(f.paid)
        expect(
          await refusedBy(f.tx, (tx) =>
            tx
              .update(bankConnectionAccountsTable)
              .set({ accountId: f.accountId }),
          ),
        ).toBe('bank_connection_accounts_one_feed')
      }))

    it('a feed of an account without imports, in another currency, or a last day without a feed', () =>
      run(async (f) => {
        await f.connect(f.free)
        const set = (values: object) =>
          refusedBy(f.tx, (tx) =>
            tx.update(bankConnectionAccountsTable).set(values),
          )
        expect(await set({ accountId: f.accountId, currency: 'USD' })).toBe(
          'bank_connection_accounts_feed_eur',
        )
        await f.tx.update(accountsTable).set({ balanceOnly: true })
        expect(await set({ accountId: f.accountId })).toBe(
          'bank_connection_accounts_feed_imported',
        )
        // A last day without a feed is dropped rather than kept.
        await f.tx
          .update(bankConnectionAccountsTable)
          .set({ lastReadOn: '2026-12-20' })
        const [row] = await f.tx.select().from(bankConnectionAccountsTable)
        expect(row.lastReadOn).toBeNull()
      }))

    it('references in clear', () =>
      run(async (f) => {
        await f.connect(f.free)
        const clear = (table: string, column: string) =>
          refusedBy(f.tx, (tx) =>
            tx.execute(sql.raw(`update ${table} set ${column} = 'clear'`)),
          )
        expect(await clear('bank_connections', 'consent_ref')).toBe(
          'bank_connections_consent_ref_encrypted',
        )
        expect(await clear('bank_connection_accounts', 'account_ref')).toBe(
          'bank_connection_accounts_account_ref_encrypted',
        )
        expect(await clear('bank_connection_accounts', 'stable_ref')).toBe(
          'bank_connection_accounts_stable_ref_encrypted',
        )
      }))

    it('a consent half given, a request without its end, odd ids', () =>
      run(async (f) => {
        await f.connect(f.free)
        const set = (values: object) =>
          refusedBy(f.tx, (tx) => tx.update(bankConnectionsTable).set(values))
        expect(await set({ consentRef: null })).toBe(
          'bank_connections_consent_iff_given',
        )
        expect(await set({ validUntil: null })).toBe(
          'bank_connections_consent_iff_given',
        )
        expect(await set({ requestHash: 'a'.repeat(64) })).toBe(
          'bank_connections_request',
        )
        expect(
          await set({ state: 'pending', consentRef: null, validUntil: null }),
        ).toBe('bank_connections_request')
        expect(await set({ provider: 'Free One' })).toBe(
          'bank_connections_provider_id',
        )
        expect(await set({ bankCountry: 'fr' })).toBe(
          'bank_connections_country',
        )
      }))
  })
})
