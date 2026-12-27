import '#/load-env'
import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  notificationPreferencesTable,
  notificationSettingsTable,
  pushSubscriptionsTable,
  recurringItemsTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import type { EmailService } from '#/email/email.service'
import { isAppPath, isSafeNotificationText } from '../notification-text'
import { NotificationsService } from '../notifications.service'
import type { PushSender } from '../web-push.service'
import { webPushOnly } from '../testing/web-push-only'
import {
  NOTE_MY_DAY_MESSAGE,
  NOTE_MY_DAY_URL,
  NoteMyDayReminder,
} from './note-my-day.reminder'
import { acceptedTerms } from '#/user/user.schema'

/**
 * « Noter ma journée » (#723) against the test database, with the real
 * catalogue, a fake push service and a fake mailer; every test rolled back.
 * Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

// Friday 4 December 2026, Paris is UTC+1.
const at = (paris: string, day = '2026-12-04') =>
  new Date(`${day}T${paris}:00+01:00`)

function device(name: string) {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
    p256dh: 'B'.repeat(87),
    auth: 'a'.repeat(22),
    deviceName: name,
  }
}

interface Context {
  tx: Tx
  service: NotificationsService
  reminder: NoteMyDayReminder
  pushes: { endpoint: string; payload: Record<string, unknown> }[]
  accountId: string
}

describe('the text', () => {
  it('never shows an amount, and opens « Ajouter une dépense »', () => {
    expect(isSafeNotificationText(NOTE_MY_DAY_MESSAGE.title)).toBe(true)
    expect(isSafeNotificationText(NOTE_MY_DAY_MESSAGE.body!)).toBe(true)
    expect(isAppPath(NOTE_MY_DAY_URL)).toBe(true)
    expect(NOTE_MY_DAY_MESSAGE).toMatchInlineSnapshot(`
      {
        "body": "Une dépense aujourd’hui ? Note-la en 10 s",
        "title": "Noter ma journée",
        "url": "/dashboard?add=expense",
      }
    `)
  })
})

describe.skipIf(!process.env.DATABASE_URL)('NoteMyDayReminder', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (context: Context) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const database = DatabaseService.within(tx)
        const pushes: Context['pushes'] = []
        const sender: PushSender = async (subscription, payload) => {
          pushes.push({
            endpoint: subscription.endpoint,
            payload: JSON.parse(payload) as Record<string, unknown>,
          })
          return { statusCode: 201 }
        }
        const mailer = {
          sendMail: async () => undefined,
        } as unknown as EmailService
        const service = new NotificationsService(
          database,
          webPushOnly(database, sender),
          mailer,
        )
        const reminder = new NoteMyDayReminder(database, service)
        reminder.onModuleInit()
        await tx.insert(pushSubscriptionsTable).values(device('iphone'))
        const [account] = await tx
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' })
          .returning({ id: accountsTable.id })
        await fn({ tx, service, reminder, pushes, accountId: account.id })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** A transaction entered by hand, as if added at `createdAt`. */
  function noted(accountId: string, createdAt: Date) {
    return {
      accountId,
      bookingDate: '2026-12-04',
      amountCents: -450,
      rawLabel: 'Boulangerie fictive',
      kind: 'expense' as const,
      manual: true,
      dedupeHash: `manual:${randomUUID()}`,
      createdAt,
    }
  }

  async function settings(tx: Tx, values: Record<string, unknown>) {
    await tx
      .insert(notificationSettingsTable)
      .values({
        kind: 'note_my_day',
        enabled: true,
        channel: 'push',
        remindAtMinute: 21 * 60,
        remindDays: 127,
        ...values,
      })
      .onConflictDoUpdate({
        target: [
          notificationSettingsTable.userId,
          notificationSettingsTable.kind,
        ],
        set: values,
      })
  }

  it('goes at 21 h every day by default, once, and opens the expense sheet', async () => {
    await inRollback(async ({ service, pushes }) => {
      expect(await service.runReminders(at('20:59'))).toBe(0)
      expect(await service.runReminders(at('21:00'))).toBe(1)
      expect(await service.runReminders(at('21:30'))).toBe(0)
      expect(pushes).toHaveLength(1)
      expect(pushes[0].payload).toMatchObject({
        title: 'Noter ma journée',
        body: 'Une dépense aujourd’hui ? Note-la en 10 s',
        url: '/dashboard?add=expense',
      })
      // And again the next evening.
      expect(await service.runReminders(at('21:00', '2026-12-05'))).toBe(1)
    })
  })

  it('follows the chosen time and days', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      // 19 h 30, weekdays only (bits Monday … Friday).
      await settings(tx, { remindAtMinute: 19 * 60 + 30, remindDays: 0b11111 })
      expect(await service.runReminders(at('19:29'))).toBe(0)
      expect(await service.runReminders(at('19:30'))).toBe(1)
      // Saturday 5 December: not a chosen day.
      expect(await service.runReminders(at('19:30', '2026-12-05'))).toBe(0)
      expect(pushes).toHaveLength(1)
    })
  })

  it('is skipped on a day something was noted by hand, unless the option is off', async () => {
    await inRollback(async ({ tx, service, pushes, accountId }) => {
      // Noted at 0 h 30 Paris today (still 3 December in UTC).
      await tx.insert(transactionsTable).values(noted(accountId, at('00:30')))
      expect(await service.runReminders(at('21:00'))).toBe(0)
      expect(pushes).toHaveLength(0)

      // The option off: it goes whatever was noted.
      await settings(tx, { onlyIfNothingNoted: false, lastRemindedOn: null })
      expect(await service.runReminders(at('21:00'))).toBe(1)
    })
  })

  it('counts neither a « Prévu » Capi made, nor yesterday’s, nor a bank row', async () => {
    await inRollback(async ({ tx, service, reminder, accountId }) => {
      const [item] = await tx
        .insert(recurringItemsTable)
        .values({
          accountId,
          merchantKey: 'STREAMFICTIF',
          direction: 'debit',
          name: 'Streaming fictif',
          status: 'confirmed',
          isFixedCost: true,
          cadence: 'monthly',
          amountType: 'fixed',
          typicalAmountCents: 999,
          confidence: 1,
          lastSeenDate: '2026-11-04',
        })
        .returning({ id: recurringItemsTable.id })
      await tx.insert(transactionsTable).values([
        {
          ...noted(accountId, at('06:00')),
          expectedRecurringItemId: item.id,
          expectedOn: '2026-12-04',
        },
        // 23 h 30 Paris yesterday.
        noted(accountId, at('23:30', '2026-12-03')),
      ])
      expect(await reminder.notedOn('2026-12-04')).toBe(false)
      expect(await service.runReminders(at('21:00'))).toBe(1)
      expect(await reminder.notedOn('2026-12-03')).toBe(true)
    })
  })

  it('never waits for the digest, and is dropped rather than sent tomorrow in quiet hours', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      // Digest at 19 h: the reminder still goes at its own time.
      await tx.insert(notificationPreferencesTable).values({
        digestEnabled: true,
        digestMinute: 19 * 60,
      })
      expect(await service.runReminders(at('21:00'))).toBe(1)
      expect(pushes).toHaveLength(1)

      // 22 h 30, inside the quiet hours (22 h–8 h): nothing tomorrow morning.
      await settings(tx, {
        remindAtMinute: 22 * 60 + 30,
        lastRemindedOn: null,
      })
      expect(await service.runReminders(at('22:30'))).toBe(0)
      expect(await service.pending()).toHaveLength(0)
      await service.dispatchDue(at('08:00', '2026-12-05'))
      expect(pushes).toHaveLength(1)

      // Quiet hours off: it goes.
      await tx
        .update(notificationPreferencesTable)
        .set({ quietHoursEnabled: false })
      await settings(tx, { lastRemindedOn: null })
      expect(await service.runReminders(at('22:30'))).toBe(1)
    })
  })

  it('is sent to nobody when turned off', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await settings(tx, { enabled: false })
      expect(await service.runReminders(at('21:00'))).toBe(0)
      expect(pushes).toHaveLength(0)
    })
  })

  it('never reads or reaches another user', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      const owner = await asSpecOwner(tx)
      const [friend] = await tx
        .insert(usersTable)
        .values({
          ...acceptedTerms(),
          email: 'ami@capi.test',
          name: 'Ami fictif',
        })
        .returning({ id: usersTable.id })
      await setOwner(tx, friend.id)
      await tx.insert(pushSubscriptionsTable).values(device('ami'))
      const [friendAccount] = await tx
        .insert(accountsTable)
        .values({ name: 'Compte de l’ami', type: 'checking' })
        .returning({ id: accountsTable.id })
      // The friend noted something today: not the owner.
      await tx
        .insert(transactionsTable)
        .values(noted(friendAccount.id, at('12:00')))
      await setOwner(tx, owner)

      expect(await service.runReminders(at('21:00'))).toBe(1)
      expect(pushes.map((push) => push.endpoint)).toEqual([
        'https://fcm.googleapis.com/fcm/send/iphone',
      ])

      // The friend's own run: noted today, so nothing.
      await setOwner(tx, friend.id)
      expect(await service.runReminders(at('21:00'))).toBe(0)
      expect(pushes).toHaveLength(1)
      const [row] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(notificationSettingsTable)
        .where(eq(notificationSettingsTable.kind, 'note_my_day'))
      // The friend's day is kept in a row of their own.
      expect(row.n).toBe(1)
    })
  })
})
