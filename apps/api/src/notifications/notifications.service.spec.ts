import { randomUUID } from 'node:crypto'
import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  notificationPreferencesTable,
  notificationQueueTable,
  notificationSettingsTable,
  pushSubscriptionsTable,
  userModulesTable,
  usersTable,
  webPushKeysTable,
} from '#/database/schema'
import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import type { ReactElement } from 'react'
import { type EmailService, renderEmail } from '#/email/email.service'
import {
  EVERY_DAY,
  type NotificationKindDefinition,
} from './notification-kinds'
import { DIGEST_TITLE, NotificationsService } from './notifications.service'
import { type PushSender, WebPushService } from './web-push.service'
import { webPushOnly } from './testing/web-push-only'
import { acceptedTerms } from '#/user/user.schema'

/**
 * The notifications' foundation (#721) against the test database: every
 * test runs in a transaction that is rolled back, with a fake push service
 * and a fake mailer. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** A kind per behaviour; the real catalogue: `notification-kinds.ts`. */
const BASE = { family: 'reminders', live: true } as const
const KINDS: Record<string, NotificationKindDefinition> = {
  budget_over: {
    ...BASE,
    urgent: false,
    defaultEnabled: true,
    defaultChannel: 'push',
  },
  new_sign_in: {
    ...BASE,
    urgent: true,
    defaultEnabled: true,
    defaultChannel: 'both',
  },
  security_new_sign_in: {
    ...BASE,
    urgent: true,
    defaultEnabled: true,
    defaultChannel: 'email',
  },
  off_by_default: {
    ...BASE,
    urgent: true,
    defaultEnabled: false,
    defaultChannel: 'push',
  },
  // A kind of the « Prévision » module (`@capi/shared/modules`).
  month_end_below_threshold: {
    ...BASE,
    urgent: true,
    defaultEnabled: true,
    defaultChannel: 'push',
  },
  evening: {
    ...BASE,
    urgent: true,
    defaultEnabled: true,
    defaultChannel: 'push',
    reminder: { defaultAtMinute: 21 * 60, defaultDays: EVERY_DAY },
  },
  evening_too: {
    ...BASE,
    urgent: true,
    defaultEnabled: true,
    defaultChannel: 'push',
    reminder: { defaultAtMinute: 21 * 60, defaultDays: EVERY_DAY },
  },
}

// Friday 4 December 2026, Paris is UTC+1.
const at = (paris: string) => new Date(`2026-12-04T${paris}:00+01:00`)

/** A subscription as a browser would give it (fake keys, fake service). */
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
  pushes: { endpoint: string; payload: Record<string, unknown> }[]
  mails: { kind: string; subject: string }[]
  /** Each email's plain text. */
  texts: string[]
  /** Each email's « Ne plus recevoir » link (#580), or null. */
  unsubscribes: (string | null)[]
  /** The status the fake push service answers, by endpoint. */
  status: Map<string, number>
}

describe.skipIf(!process.env.DATABASE_URL)('NotificationsService', () => {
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
        const context: Context = {
          tx,
          pushes: [],
          mails: [],
          texts: [],
          unsubscribes: [],
          status: new Map(),
        } as unknown as Context
        const sender: PushSender = async (subscription, payload) => {
          const statusCode = context.status.get(subscription.endpoint) ?? 201
          if (statusCode >= 400)
            throw Object.assign(new Error(), { statusCode })
          context.pushes.push({
            endpoint: subscription.endpoint,
            payload: JSON.parse(payload) as Record<string, unknown>,
          })
          return { statusCode }
        }
        const email = {
          sendMail: vi.fn(
            async (
              kind: string,
              _to: string,
              t: { subject: string; element: ReactElement },
            ) => {
              context.mails.push({ kind, subject: t.subject })
              const { html, text } = await renderEmail(t.element)
              context.texts.push(text)
              const link = /href="([^"]*\/ne-plus-recevoir[^"]*)"/.exec(html)
              context.unsubscribes.push(
                link ? link[1].replaceAll('&amp;', '&') : null,
              )
              return 'sent'
            },
          ),
        } as unknown as EmailService
        context.service = new NotificationsService(
          database,
          webPushOnly(database, sender),
          email,
          KINDS,
        )
        await fn(context)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** Expects `write` to be refused by the database (in a savepoint). */
  async function refused(tx: Tx, write: (sp: Tx) => Promise<unknown>) {
    await expect(tx.transaction(async (sp) => write(sp))).rejects.toThrow()
  }

  it('sends now, outside the quiet hours, to every device of the user', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx
        .insert(pushSubscriptionsTable)
        .values([device('iphone'), device('mac')])
      expect(
        await service.notify(
          'budget_over',
          { title: 'Budget Courses dépassé', url: '/budget' },
          at('10:00'),
        ),
      ).toBe('sent')
      expect(pushes.map((push) => push.endpoint).sort()).toEqual([
        'https://fcm.googleapis.com/fcm/send/iphone',
        'https://fcm.googleapis.com/fcm/send/mac',
      ])
      // The payload: a short title, the page, the badge; never an amount.
      expect(pushes[0].payload).toMatchInlineSnapshot(`
        {
          "badge": 0,
          "title": "Budget Courses dépassé",
          "url": "/budget",
        }
      `)
      const rows = await tx.select().from(pushSubscriptionsTable)
      expect(rows.every((row) => row.lastUsedAt !== null)).toBe(true)
      expect(await service.pending()).toEqual([])
    })
  })

  it("never sends to another user's devices", async () => {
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
      await tx.insert(pushSubscriptionsTable).values(device('friend-phone'))
      await setOwner(tx, owner)
      await tx.insert(pushSubscriptionsTable).values(device('owner-phone'))

      await service.notify(
        'budget_over',
        { title: 'Budget Courses dépassé', url: '/budget' },
        at('10:00'),
      )
      expect(pushes.map((push) => push.endpoint)).toEqual([
        'https://fcm.googleapis.com/fcm/send/owner-phone',
      ])
    })
  })

  it('deletes a device the push service says is gone (404, 410), keeps it on other errors', async () => {
    await inRollback(async ({ tx, service, status }) => {
      await tx
        .insert(pushSubscriptionsTable)
        .values([
          device('gone'),
          device('missing'),
          device('busy'),
          device('ok'),
        ])
      status.set('https://fcm.googleapis.com/fcm/send/gone', 410)
      status.set('https://fcm.googleapis.com/fcm/send/missing', 404)
      status.set('https://fcm.googleapis.com/fcm/send/busy', 503)
      await service.notify(
        'budget_over',
        { title: 'Budget Courses dépassé', url: '/budget' },
        at('10:00'),
      )
      const left = await tx
        .select({ name: pushSubscriptionsTable.deviceName })
        .from(pushSubscriptionsTable)
      expect(left.map((row) => row.name).sort()).toEqual(['busy', 'ok'])
    })
  })

  it('never calls a stored device that is not a known push service (#764)', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      // A row from before the check: an internal host, never called.
      await tx
        .insert(pushSubscriptionsTable)
        .values([
          { ...device('internal'), endpoint: 'https://db.internal/x' },
          device('ok'),
        ])
      await service.notify(
        'budget_over',
        { title: 'Budget Courses dépassé', url: '/budget' },
        at('10:00'),
      )
      expect(pushes.map((push) => push.endpoint)).toEqual([
        'https://fcm.googleapis.com/fcm/send/ok',
      ])
      const left = await tx
        .select({ name: pushSubscriptionsTable.deviceName })
        .from(pushSubscriptionsTable)
      expect(left.map((row) => row.name)).toEqual(['ok'])
    })
  })

  it('holds what falls in the quiet hours until they end (22 h–8 h by default)', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      expect(
        await service.notify(
          'new_sign_in',
          { title: 'Nouvelle connexion', url: '/settings/security' },
          at('23:30'),
        ),
      ).toBe('queued')
      const [queued] = await service.pending()
      expect(queued.deliverAfter.toISOString()).toBe('2026-12-05T07:00:00.000Z')

      expect(await service.dispatchDue(new Date('2026-12-05T06:59:00Z'))).toBe(
        0,
      )
      expect(pushes).toEqual([])
      expect(await service.dispatchDue(new Date('2026-12-05T07:00:00Z'))).toBe(
        1,
      )
      expect(pushes).toHaveLength(1)
      expect(await service.dispatchDue(new Date('2026-12-05T07:01:00Z'))).toBe(
        0,
      )
    })
  })

  it('follows the quiet hours the user chose, or none', async () => {
    await inRollback(async ({ tx, service }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      await tx.insert(notificationPreferencesTable).values({
        quietStartMinute: 12 * 60,
        quietEndMinute: 14 * 60,
      })
      const message = { title: 'Nouvelle connexion', url: '/settings' }
      expect(await service.notify('new_sign_in', message, at('23:30'))).toBe(
        'sent',
      )
      expect(await service.notify('new_sign_in', message, at('12:30'))).toBe(
        'queued',
      )
      await tx
        .update(notificationPreferencesTable)
        .set({ quietHoursEnabled: false })
      expect(await service.notify('new_sign_in', message, at('12:45'))).toBe(
        'sent',
      )
    })
  })

  it('groups what can wait into one daily digest, urgent ones go at once', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      await tx
        .insert(notificationPreferencesTable)
        .values({ digestEnabled: true, digestMinute: 19 * 60 })
      expect(
        await service.notify(
          'budget_over',
          { title: 'Budget Courses dépassé', url: '/budget' },
          at('09:00'),
        ),
      ).toBe('queued')
      await service.notify(
        'budget_over',
        { title: 'Budget Loisirs dépassé', url: '/budget' },
        at('11:00'),
      )
      expect(
        await service.notify(
          'new_sign_in',
          { title: 'Nouvelle connexion', url: '/settings/security' },
          at('12:00'),
        ),
      ).toBe('sent')
      expect(pushes.map((push) => push.payload.title)).toEqual([
        'Nouvelle connexion',
      ])

      expect(await service.dispatchDue(at('19:00'))).toBe(1)
      expect(pushes[1].payload).toEqual({
        title: DIGEST_TITLE,
        body: 'Budget Courses dépassé\nBudget Loisirs dépassé',
        url: '/dashboard',
        badge: 0,
      })
    })
  })

  it('sends nothing for a kind the user turned off (or off by default)', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      await tx
        .insert(notificationSettingsTable)
        .values({ kind: 'budget_over', enabled: false, channel: 'push' })
      const message = { title: 'Budget Courses dépassé', url: '/budget' }
      expect(await service.notify('budget_over', message, at('10:00'))).toBe(
        'off',
      )
      expect(await service.notify('off_by_default', message, at('10:00'))).toBe(
        'off',
      )
      expect(pushes).toEqual([])
      expect(await service.pending()).toEqual([])
    })
  })

  it('sends nothing of a module the user switched off, and sends it again once on (#982)', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      const message = { title: 'Fin de mois sous le seuil', url: '/dashboard' }
      await tx
        .insert(userModulesTable)
        .values({ module: 'forecast', enabled: false })
      expect(
        await service.notify('month_end_below_threshold', message, at('10:00')),
      ).toBe('off')
      // A core kind is never held back by a module.
      expect(
        await service.notify(
          'budget_over',
          { title: 'Budget Courses dépassé', url: '/budget' },
          at('10:00'),
        ),
      ).toBe('sent')
      await tx
        .update(userModulesTable)
        .set({ enabled: true })
        .where(eq(userModulesTable.module, 'forecast'))
      expect(
        await service.notify('month_end_below_threshold', message, at('10:01')),
      ).toBe('sent')
      expect(pushes).toHaveLength(2)
    })
  })

  it('sends by email on the email channel, and on both', async () => {
    await inRollback(async ({ tx, service, pushes, mails }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      await service.notify(
        'new_sign_in',
        { title: 'Nouvelle connexion', url: '/settings/security' },
        at('10:00'),
      )
      expect(pushes).toHaveLength(1)
      expect(mails).toEqual([
        { kind: 'notification', subject: 'Nouvelle connexion' },
      ])
      await tx
        .insert(notificationSettingsTable)
        .values({ kind: 'budget_over', enabled: true, channel: 'email' })
      await service.notify(
        'budget_over',
        { title: 'Budget Courses dépassé', url: '/budget' },
        at('10:00'),
      )
      expect(pushes).toHaveLength(1)
      expect(mails).toHaveLength(2)
    })
  })

  it('shows a shared expense’s amount in the email alone, read when it goes', async () => {
    await inRollback(async ({ tx, service, pushes, mails, texts }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      let remainingCents = 2460
      service.notices.registerClaims(async (_db, ids) =>
        ids.map(() => ({
          title: 'Restaurant',
          bookedOn: '2026-11-19',
          fullyRepaid: false,
          amountCents: 2460,
          repaidCents: 0,
          remainingCents,
          disputeNote: null,
        })),
      )
      const claimIds = ['00000000-0000-4000-8000-000000000001']
      const message = {
        title: 'Alex a ajouté une dépense à partager',
        body: 'Restaurant · 19 nov.',
        url: '/owed',
        claimIds,
      }
      // Waiting for the quiet hours to end: ids only.
      await service.notify('new_sign_in', message, at('23:30'))
      const [queued] = await service.pending()
      expect(queued.claimIds).toEqual(claimIds)
      expect(JSON.stringify(queued)).not.toMatch(/24,60|2460/)
      remainingCents = 1000
      await service.dispatchDue(new Date('2026-12-05T12:00:00+01:00'))
      expect(JSON.stringify(pushes)).not.toMatch(/€|\d,\d/)
      expect(mails[0].subject).toBe(message.title)
      expect(texts[0]).toMatch(/24,60\s€/)
    })
  })

  it('gives each email its « Ne plus recevoir » link, never security’s', async () => {
    await inRollback(async ({ tx, service, unsubscribes }) => {
      await tx
        .insert(notificationSettingsTable)
        .values({ kind: 'budget_over', enabled: true, channel: 'email' })
      await service.notify(
        'budget_over',
        { title: 'Budget Courses dépassé', url: '/budget' },
        at('10:00'),
      )
      expect(unsubscribes).toHaveLength(1)
      const link = new URL(unsubscribes[0]!)
      expect(link.pathname).toBe('/ne-plus-recevoir')
      expect(link.searchParams.get('k')).toBe('budget_over')
      await service.notify(
        'security_new_sign_in',
        { title: 'Nouvelle connexion', url: '/settings' },
        at('10:00'),
      )
      expect(unsubscribes).toEqual([unsubscribes[0], null])
    })
  })

  it('refuses a text with an amount, a figure with cents or an account number, and another site', async () => {
    await inRollback(async ({ service }) => {
      for (const title of [
        'Paiement de 40 €',
        'Solde 1 234,56',
        'Compte 30004 bloqué',
        'Reste 12.50',
      ]) {
        await expect(
          service.notify('new_sign_in', { title, url: '/' }, at('10:00')),
        ).rejects.toThrow(/never shows an amount/)
      }
      await expect(
        service.notify(
          'new_sign_in',
          { title: 'Nouvelle connexion', url: '//exemple.test' },
          at('10:00'),
        ),
      ).rejects.toThrow(/page of the app/)
      // Counts stay possible.
      await expect(
        service.notify(
          'new_sign_in',
          { title: '3 opérations à revoir', url: '/review' },
          at('10:00'),
        ),
      ).resolves.toBe('sent')
    })
  })

  it('queues a reminder once a day, from its time, on its days', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      const write = vi.fn(async () => ({
        title: 'Noter ma journée',
        url: '/transactions',
      }))
      service.registerReminder('evening', write)

      expect(await service.runReminders(at('20:59'))).toBe(0)
      expect(await service.runReminders(at('21:00'))).toBe(1)
      expect(pushes.map((push) => push.payload.title)).toEqual([
        'Noter ma journée',
      ])
      expect(await service.runReminders(at('21:30'))).toBe(0)
      expect(write).toHaveBeenCalledTimes(1)

      // Not on a day the user left out: Saturday only, and today is Friday.
      await tx
        .update(notificationSettingsTable)
        .set({ remindDays: 1 << 5, lastRemindedOn: null })
        .where(eq(notificationSettingsTable.kind, 'evening'))
      expect(await service.runReminders(at('21:45'))).toBe(0)
    })
  })

  it('a reminder that fails is tried again, the others go (#1368)', async () => {
    await inRollback(async ({ tx, service, pushes }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))
      const message = { title: 'Noter ma journée', url: '/transactions' }
      const failing = vi
        .fn(async () => message)
        .mockRejectedValueOnce(new Error('synthetic'))
      service.registerReminder('evening', failing)
      service.registerReminder('evening_too', async () => message)

      expect(await service.runReminders(at('21:00'))).toBe(1)
      expect(await service.runReminders(at('21:01'))).toBe(1)
      expect(await service.runReminders(at('21:02'))).toBe(0)
      expect(failing).toHaveBeenCalledTimes(2)
      expect(pushes).toHaveLength(2)
    })
  })

  it('reminds an admin account of nothing (#1368)', async () => {
    await inRollback(async ({ tx, service }) => {
      const write = vi.fn(async () => null)
      service.registerReminder('evening', write)
      await asTableOwner(tx, () => tx.update(usersTable).set({ role: 'admin' }))
      expect(await service.runReminders(at('21:00'))).toBe(0)
      expect(write).not.toHaveBeenCalled()
    })
  })

  it('refuses a reminder kind that is not one', async () => {
    await inRollback(async ({ service }) => {
      expect(() =>
        service.registerReminder('budget_over', async () => null),
      ).toThrow(/Not a reminder kind/)
    })
  })

  describe('database rules', () => {
    it('refuses a subscription that is not https, or with bad keys or name', async () => {
      await inRollback(async ({ tx }) => {
        await refused(tx, (sp) =>
          sp.insert(pushSubscriptionsTable).values({
            ...device('a'),
            endpoint: 'http://fcm.googleapis.com/fcm/send/a',
          }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(pushSubscriptionsTable)
            .values({ ...device('b'), auth: 'x' }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(pushSubscriptionsTable)
            .values({ ...device('c'), deviceName: '' }),
        )
        await tx.insert(pushSubscriptionsTable).values(device('d'))
        await refused(tx, (sp) =>
          sp.insert(pushSubscriptionsTable).values(device('d')),
        )
      })
    })

    it('refuses a queued notification about no expense, or about too many', async () => {
      await inRollback(async ({ tx }) => {
        for (const count of [0, 101]) {
          await refused(tx, (sp) =>
            sp.insert(notificationQueueTable).values({
              kind: 'repayment_requested',
              title: 'Demande de remboursement',
              url: '/owed',
              channel: 'email',
              digest: false,
              deliverAfter: at('10:00'),
              claimIds: Array.from({ length: count }, () => randomUUID()),
            }),
          )
        }
      })
    })

    it('refuses quiet hours that start when they end, or a minute out of the day', async () => {
      await inRollback(async ({ tx }) => {
        await refused(tx, (sp) =>
          sp
            .insert(notificationPreferencesTable)
            .values({ quietStartMinute: 600, quietEndMinute: 600 }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationPreferencesTable)
            .values({ digestMinute: 1440 }),
        )
        await tx.insert(notificationPreferencesTable).values({})
        await refused(tx, (sp) =>
          sp.insert(notificationPreferencesTable).values({}),
        )
      })
    })

    it('refuses a reminder with a time but no days, or no day at all', async () => {
      await inRollback(async ({ tx }) => {
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            kind: 'evening',
            enabled: true,
            channel: 'push',
            remindAtMinute: 1260,
          }),
        )
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            kind: 'evening',
            enabled: true,
            channel: 'push',
            remindAtMinute: 1260,
            remindDays: 0,
          }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationSettingsTable)
            .values({ kind: 'Evening!', enabled: true, channel: 'push' }),
        )
      })
    })

    it('refuses a waiting notification with an amount or another site', async () => {
      await inRollback(async ({ tx }) => {
        const row = {
          kind: 'budget_over',
          title: 'Budget Courses dépassé',
          url: '/budget',
          channel: 'push' as const,
          digest: false,
          deliverAfter: at('10:00'),
        }
        await refused(tx, (sp) =>
          sp
            .insert(notificationQueueTable)
            .values({ ...row, title: 'Dépense de 40 €' }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationQueueTable)
            .values({ ...row, body: 'Solde 1 234,56' }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationQueueTable)
            .values({ ...row, body: 'IBAN 76300040' }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationQueueTable)
            .values({ ...row, url: '//exemple.test' }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationQueueTable)
            .values({ ...row, url: 'https://exemple.test' }),
        )
        await refused(tx, (sp) =>
          sp.insert(notificationQueueTable).values({ ...row, title: '' }),
        )
        await tx.insert(notificationQueueTable).values(row)
      })
    })

    it('keeps one VAPID key pair for the instance', async () => {
      await inRollback(async ({ tx, service }) => {
        void service
        const push = new WebPushService(DatabaseService.within(tx))
        const key = await push.publicKey()
        expect(key).toMatch(/^[A-Za-z0-9_-]{87}$/)
        // A new server reads the same pair.
        expect(
          await new WebPushService(DatabaseService.within(tx)).publicKey(),
        ).toBe(key)
        await refused(tx, (sp) =>
          sp.insert(webPushKeysTable).values({
            publicKey: 'B'.repeat(87),
            privateKey: 'a'.repeat(43),
          }),
        )
        await refused(tx, (sp) =>
          sp.execute(sql`update web_push_keys set singleton = false`),
        )
      })
    })
  })
})
