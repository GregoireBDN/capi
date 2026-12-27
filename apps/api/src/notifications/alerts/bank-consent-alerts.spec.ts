import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DAY_MS } from '#/common/durations'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  bankConnectionAccountsTable,
  bankConnectionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import type { EmailService } from '#/email'
import { NotificationsJob } from '../notifications.job'
import { NotificationsService } from '../notifications.service'
import { pushSubscriptionsTable } from '../notifications.schema'
import { assertSafeMessage } from '../notification-text'
import type { PushSender } from '../web-push.service'
import { webPushOnly } from '../testing/web-push-only'
import { AlertsService } from './alerts.service'
import { BankConsentAlerts, consentMessage } from './bank-consent-alerts'

/** Bank consents to renew (#1315). Synthetic data only, rolled back. */

type Tx = Parameters<
  Parameters<PostgresJsDatabase<typeof schema>['transaction']>[0]
>[0]

const ROLLBACK = Symbol('rollback')
/** Noon in Paris, outside the quiet hours. */
const NOW = new Date('2026-12-23T11:00:00Z')
const NIGHT = new Date('2026-12-23T23:30:00Z')
const MORNING = new Date('2026-12-24T07:30:00Z')
const inDays = (days: number, from = NOW) =>
  new Date(from.getTime() + days * DAY_MS)

const item = (days: number, ended = false) => ({
  subject: '0',
  name: null,
  url: '/import',
  days,
  ended,
})

describe('the text', () => {
  it('says when, never which bank or account', () => {
    const bodies = [[item(7)], [item(1)], [item(0)], [item(-1, true)]].map(
      (items) => consentMessage(items).body,
    )
    expect(bodies).toEqual([
      'À renouveler d’ici 7 jours',
      'À renouveler d’ici demain',
      'À renouveler aujourd’hui',
      'Terminée : à renouveler',
    ])
    const several = consentMessage([item(3), item(-1, true)])
    expect(several).toEqual({
      title: 'Connexion à la banque',
      body: '2 connexions à renouveler',
      url: '/import',
    })
    expect(() => assertSafeMessage(several)).not.toThrow()
  })
})

describe.skipIf(!process.env.DATABASE_URL)('Bank consent alerts', () => {
  let client: postgres.Sql
  let db: PostgresJsDatabase<typeof schema>

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(async () => {
    await client.end()
  })

  async function fixture(tx: Tx) {
    await asSpecOwner(tx)
    const database = DatabaseService.within(tx)
    const pushes: (string | undefined)[] = []
    const sender: PushSender = async (_subscription, payload) => {
      pushes.push((JSON.parse(payload) as { body?: string }).body)
      return { statusCode: 201 }
    }
    const notifications = new NotificationsService(
      database,
      webPushOnly(database, sender),
      { sendMail: async () => undefined } as unknown as EmailService,
    )
    const alerts = new AlertsService(database, notifications)
    new BankConsentAlerts(alerts, database).onModuleInit()
    await tx.insert(pushSubscriptionsTable).values({
      endpoint: 'https://fcm.googleapis.com/fcm/send/telephone',
      p256dh: 'B'.repeat(87),
      auth: 'a'.repeat(22),
      deviceName: 'iPhone',
    })
    /** A connection ending then; it feeds an account unless told not to. */
    const connect = async (validUntil: Date, feeds = true) => {
      const [{ id }] = await tx
        .insert(bankConnectionsTable)
        .values({
          provider: 'fake',
          bankName: 'Banque fictive',
          bankCountry: 'FR',
          state: 'active',
          consentRef: 'consent',
          validUntil,
        })
        .returning({ id: bankConnectionsTable.id })
      const [account] = await tx
        .insert(accountsTable)
        .values({ name: `Compte ${id}`, type: 'checking' })
        .returning({ id: accountsTable.id })
      await tx.insert(bankConnectionAccountsTable).values({
        connectionId: id,
        accountRef: 'ref',
        kind: 'checking',
        currency: 'EUR',
        accountId: feeds ? account.id : null,
      })
      return { id, accountId: account.id }
    }
    const update = (
      id: string,
      set: Partial<typeof bankConnectionsTable.$inferInsert>,
    ) =>
      tx
        .update(bankConnectionsTable)
        .set(set)
        .where(eq(bankConnectionsTable.id, id))
    /** As the clock does each minute; what the phone got. */
    const tick = async (now: Date) => {
      const before = pushes.length
      await alerts.run(now)
      await notifications.dispatchDue(now)
      return pushes.slice(before)
    }
    const job = new NotificationsJob(database, notifications, alerts)
    return { tx, connect, update, tick, notifications, job, pushes }
  }

  async function run(
    fn: (f: Awaited<ReturnType<typeof fixture>>) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await fn(await fixture(tx))
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('tells a week before, once, then once more when it is over', () =>
    run(async ({ connect, tick }) => {
      await connect(inDays(8))
      expect(await tick(NOW)).toEqual([])
      expect(await tick(inDays(1))).toEqual(['À renouveler d’ici 7 jours'])
      expect(await tick(inDays(2))).toEqual([])
      expect(await tick(inDays(9))).toEqual(['Terminée : à renouveler'])
      expect(await tick(inDays(10))).toEqual([])
    }))

  it('tells at once when the provider ended it early', () =>
    run(async ({ connect, update, tick }) => {
      const { id } = await connect(inDays(90))
      expect(await tick(NOW)).toEqual([])
      await update(id, { state: 'ended' })
      expect(await tick(NOW)).toEqual(['Terminée : à renouveler'])
    }))

  it('says nothing once renewed, and starts again for the new consent', () =>
    run(async ({ connect, update, tick }) => {
      const { id } = await connect(inDays(5))
      expect(await tick(NOW)).toEqual(['À renouveler d’ici 5 jours'])
      await update(id, { validUntil: inDays(180) })
      expect(await tick(inDays(6))).toEqual([])
      expect(await tick(inDays(173))).toEqual(['À renouveler d’ici 7 jours'])
    }))

  it('drops the one waiting for the morning when renewed meanwhile', () =>
    run(async ({ connect, update, tick, notifications }) => {
      const { id } = await connect(inDays(5))
      expect(await tick(NIGHT)).toEqual([])
      expect(await notifications.pending()).toHaveLength(1)
      await update(id, { validUntil: inDays(180) })
      expect(await tick(MORNING)).toEqual([])
      expect(await notifications.pending()).toHaveLength(0)
    }))

  it('still tells the other one when only one of two is renewed', () =>
    run(async ({ connect, update, tick }) => {
      const { id } = await connect(inDays(5))
      await connect(inDays(6))
      expect(await tick(NIGHT)).toEqual([])
      await update(id, { validUntil: inDays(180) })
      expect(await tick(MORNING)).toEqual(['À renouveler d’ici 5 jours'])
    }))

  it('goes even when a reminder fails', () =>
    run(async ({ connect, notifications, job, pushes }) => {
      await connect(inDays(5))
      notifications.registerReminder('statement_to_import', () =>
        Promise.reject(new Error('locked')),
      )
      // A Saturday noon: the reminder's day and time.
      await job.run(inDays(3))
      expect(pushes).toContain('À renouveler d’ici 2 jours')
    }))

  it('leaves out a consent that feeds no open account', () =>
    run(async ({ tx, connect, tick }) => {
      await connect(inDays(2), false)
      const { accountId } = await connect(inDays(2))
      await tx
        .update(accountsTable)
        .set({ archivedAt: NOW })
        .where(eq(accountsTable.id, accountId))
      expect(await tick(NOW)).toEqual([])
    }))
})
