import '#/load-env'
import { generateKeyPairSync, verify } from 'node:crypto'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  nativeDevicesTable,
  notificationQueueTable,
  pushSubscriptionsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import type { EmailService } from '#/email/email.service'
import { acceptedTerms } from '#/user/user.schema'
import {
  type ApnsKey,
  ApnsProviderToken,
  type ApnsRequest,
  type ApnsResponse,
} from './apns-client'
import { NativePushService } from './native-push.service'
import type { NotificationKindDefinition } from './notification-kinds'
import { NotificationsService } from './notifications.service'
import { PushService } from './push.service'
import { type PushSender, WebPushService } from './web-push.service'

/**
 * The installed app's channel (#1501) against the test database, with a
 * fake Apple service and a fake web push service: every test runs in a
 * transaction that is rolled back. Synthetic data only; the key is made
 * for the run.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
})
const KEY: ApnsKey = {
  keyId: 'ABCDE12345',
  teamId: 'TEAM123456',
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  topic: 'app.capi.fictive',
}

const KINDS: Record<string, NotificationKindDefinition> = {
  budget_over: {
    family: 'reminders',
    live: true,
    urgent: true,
    defaultEnabled: true,
    defaultChannel: 'push',
  },
}

// Friday 4 December 2026, 10:00 in Paris: outside the quiet hours.
const NOW = new Date('2026-12-04T10:00:00+01:00')
const MESSAGE = { title: 'Budget Courses dépassé', url: '/budget' }

/** A phone as the installed app registers it (a fake token). */
function phone(letter: string, model: 'iphone' | 'ipad' = 'iphone') {
  return {
    token: letter.repeat(64),
    model,
    environment: 'production' as const,
    deviceName: model === 'iphone' ? 'iPhone' : 'iPad',
  }
}

/** A browser's subscription, as the web app names it. */
function browser(name: string, service: 'apple' | 'google') {
  return {
    endpoint:
      service === 'apple'
        ? `https://web.push.apple.com/${name}`
        : `https://fcm.googleapis.com/fcm/send/${name}`,
    p256dh: 'B'.repeat(87),
    auth: 'a'.repeat(22),
    deviceName: name,
  }
}

interface Context {
  tx: Tx
  service: NotificationsService
  native: NativePushService
  /** What reached the fake Apple service. */
  apple: ApnsRequest[]
  /** What reached the fake web push service, by endpoint. */
  web: string[]
  /** What the fake Apple service answers, by token. */
  answers: Map<string, ApnsResponse>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'the installed app’s channel',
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

    async function inRollback(
      fn: (context: Context) => Promise<void>,
      key: ApnsKey | null = KEY,
    ) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const database = DatabaseService.within(tx)
          const apple: ApnsRequest[] = []
          const web: string[] = []
          const answers = new Map<string, ApnsResponse>()
          const native = new NativePushService(
            database,
            async (request) => {
              apple.push(request)
              return answers.get(request.token) ?? { status: 200 }
            },
            key,
          )
          const webSender: PushSender = async (subscription) => {
            web.push(subscription.endpoint)
            return { statusCode: 201 }
          }
          const service = new NotificationsService(
            database,
            new PushService(new WebPushService(database, webSender), native),
            {} as EmailService,
            KINDS,
          )
          await fn({ tx, service, native, apple, web, answers })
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

    it('sends a notification to the phone through Apple, signed with the key', async () => {
      await inRollback(async ({ tx, service, apple }) => {
        await tx
          .insert(nativeDevicesTable)
          .values([phone('a'), { ...phone('b'), environment: 'sandbox' }])
        expect(await service.notify('budget_over', MESSAGE, NOW)).toBe('sent')

        expect(apple.map((request) => request.environment).sort()).toEqual([
          'production',
          'sandbox',
        ])
        const [request] = apple
        expect(request.topic).toBe('app.capi.fictive')
        expect(JSON.parse(request.body)).toEqual({
          aps: {
            alert: { title: 'Budget Courses dépassé' },
            sound: 'default',
            badge: 0,
          },
          url: '/budget',
        })
        // The provider token: an ES256 JWT of the team, signed by the key.
        const [head, claims, signature] = request.authorization
          .replace(/^bearer /, '')
          .split('.')
        expect(JSON.parse(Buffer.from(head, 'base64url').toString())).toEqual({
          alg: 'ES256',
          kid: 'ABCDE12345',
        })
        expect(
          JSON.parse(Buffer.from(claims, 'base64url').toString()),
        ).toMatchObject({ iss: 'TEAM123456' })
        expect(
          verify(
            'sha256',
            Buffer.from(`${head}.${claims}`),
            { key: publicKey, dsaEncoding: 'ieee-p1363' },
            Buffer.from(signature, 'base64url'),
          ),
        ).toBe(true)

        const rows = await tx.select().from(nativeDevicesTable)
        expect(rows.every((row) => row.lastUsedAt !== null)).toBe(true)
      })
    })

    it('never carries an amount, a balance, a bank label or an account number', async () => {
      await inRollback(async ({ tx, service, apple }) => {
        await tx.insert(nativeDevicesTable).values(phone('a'))
        const unsafe = [
          { title: 'Budget dépassé de 312,40 €', url: '/budget' },
          { title: 'Solde', body: 'Il reste 1204.50 sur le compte', url: '/' },
          { title: 'CB CARREFOUR 4512 12,90', url: '/transactions' },
          { title: 'Compte 00020012345', url: '/accounts' },
        ]
        // In code: refused before anything is queued or sent.
        for (const message of unsafe) {
          await expect(
            service.notify('budget_over', message, NOW),
          ).rejects.toThrow(/never shows an amount/)
        }
        // In the database: the queue every channel reads from refuses it too.
        for (const message of unsafe) {
          await refused(tx, (sp) =>
            sp.insert(notificationQueueTable).values({
              kind: 'budget_over',
              channel: 'push',
              digest: false,
              deliverAfter: NOW,
              body: null,
              ...message,
            }),
          )
        }
        expect(await service.dispatchDue(NOW)).toBe(0)
        expect(apple).toEqual([])

        // What does go shows no figure at all but the badge's count.
        await service.notify(
          'budget_over',
          { ...MESSAGE, body: 'Ouvre Capi pour le détail.' },
          NOW,
        )
        expect(apple).toHaveLength(1)
        expect(apple[0].body).not.toMatch(/€|[0-9][.,][0-9]{2}|[0-9]{5}/)
      })
    })

    it('notifies one phone once: the app, not the website installed on it', async () => {
      await inRollback(async ({ tx, service, apple, web }) => {
        await tx.insert(nativeDevicesTable).values(phone('a'))
        await tx
          .insert(pushSubscriptionsTable)
          .values([
            browser('iPhone', 'apple'),
            browser('iPad', 'apple'),
            browser('Mac', 'apple'),
            browser('Android', 'google'),
          ])
        await service.notify('budget_over', MESSAGE, NOW)

        expect(apple.map((request) => request.token)).toEqual(['a'.repeat(64)])
        expect(web.sort()).toEqual([
          'https://fcm.googleapis.com/fcm/send/Android',
          'https://web.push.apple.com/Mac',
          'https://web.push.apple.com/iPad',
        ])
        // The website's subscription is kept: it takes over without the app.
        expect(await tx.select().from(pushSubscriptionsTable)).toHaveLength(4)
      })
    })

    it('falls back on the website’s subscription when Apple refuses the phone', async () => {
      await inRollback(async ({ tx, service, web, answers }) => {
        await tx.insert(nativeDevicesTable).values(phone('a'))
        await tx
          .insert(pushSubscriptionsTable)
          .values(browser('iPhone', 'apple'))
        answers.set('a'.repeat(64), { status: 503 })
        await service.notify('budget_over', MESSAGE, NOW)
        expect(web).toEqual(['https://web.push.apple.com/iPhone'])
      })
    })

    it('sends nothing to Apple without the key, and the browsers still get it', async () => {
      await inRollback(async ({ tx, service, native, apple, web }) => {
        await tx.insert(nativeDevicesTable).values(phone('a'))
        await tx
          .insert(pushSubscriptionsTable)
          .values(browser('iPhone', 'apple'))
        expect(native.enabled).toBe(false)
        expect(await service.notify('budget_over', MESSAGE, NOW)).toBe('sent')
        expect(apple).toEqual([])
        expect(web).toEqual(['https://web.push.apple.com/iPhone'])
        // The phone stays registered for the day the key is there.
        expect(await tx.select().from(nativeDevicesTable)).toHaveLength(1)
      }, null)
    })

    it('deletes a phone only when Apple says it is gone (410)', async () => {
      await inRollback(async ({ tx, service, answers }) => {
        await tx
          .insert(nativeDevicesTable)
          .values([phone('a'), phone('b'), phone('c'), phone('d'), phone('e')])
        answers.set('a'.repeat(64), { status: 410, reason: 'Unregistered' })
        answers.set('b'.repeat(64), { status: 400, reason: 'BadDeviceToken' })
        answers.set('c'.repeat(64), {
          status: 403,
          reason: 'InvalidProviderToken',
        })
        answers.set('d'.repeat(64), { status: 500 })
        await service.notify('budget_over', MESSAGE, NOW)
        const left = await tx
          .select({ token: nativeDevicesTable.token })
          .from(nativeDevicesTable)
        expect(left.map((row) => row.token[0]).sort()).toEqual([
          'b',
          'c',
          'd',
          'e',
        ])
      })
    })

    it("never sends to another user's phone", async () => {
      await inRollback(async ({ tx, service, apple }) => {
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
        await tx.insert(nativeDevicesTable).values(phone('f'))
        await setOwner(tx, owner)
        await tx.insert(nativeDevicesTable).values(phone('a'))

        await service.notify('budget_over', MESSAGE, NOW)
        expect(apple.map((request) => request.token)).toEqual(['a'.repeat(64)])
      })
    })

    it('registers a phone once, and renews what it says of itself', async () => {
      await inRollback(async ({ native }) => {
        const first = await native.register(phone('a'))
        const again = await native.register({
          ...phone('a'),
          environment: 'sandbox',
          deviceName: 'iPhone de test',
        })
        expect(again.id).toBe(first.id)
        expect(await native.devices()).toMatchObject([
          { environment: 'sandbox', deviceName: 'iPhone de test' },
        ])
        expect(await native.remove(first.id)).toBe(true)
        expect(await native.remove(first.id)).toBe(false)
      })
    })

    it('keeps the provider token fifty minutes, and signs a new one when Apple refuses it', () => {
      const token = new ApnsProviderToken(KEY)
      const start = NOW.getTime()
      const first = token.at(start)
      expect(token.at(start + 49 * 60_000)).toBe(first)
      expect(token.at(start + 51 * 60_000)).not.toBe(first)
      const second = token.at(start + 52 * 60_000)
      token.forget()
      expect(token.at(start + 53 * 60_000)).not.toBe(second)
    })

    describe('database rules', () => {
      it('refuses a token that is not hexadecimal, an unknown model or service, a bad name', async () => {
        await inRollback(async ({ tx }) => {
          await refused(tx, (sp) =>
            sp
              .insert(nativeDevicesTable)
              .values({ ...phone('a'), token: '../3/device/x' }),
          )
          await refused(tx, (sp) =>
            sp
              .insert(nativeDevicesTable)
              .values({ ...phone('a'), token: 'A'.repeat(64) }),
          )
          await refused(tx, (sp) =>
            sp
              .insert(nativeDevicesTable)
              .values({ ...phone('a'), model: 'android' as 'iphone' }),
          )
          await refused(tx, (sp) =>
            sp.insert(nativeDevicesTable).values({
              ...phone('a'),
              environment: 'staging' as 'sandbox',
            }),
          )
          await refused(tx, (sp) =>
            sp
              .insert(nativeDevicesTable)
              .values({ ...phone('a'), deviceName: '' }),
          )
          await refused(tx, (sp) =>
            sp
              .insert(nativeDevicesTable)
              .values({ ...phone('a'), deviceName: 'x'.repeat(61) }),
          )
        })
      })

      it('refuses the same phone twice for one user', async () => {
        await inRollback(async ({ tx }) => {
          await tx.insert(nativeDevicesTable).values(phone('a'))
          await refused(tx, (sp) =>
            sp.insert(nativeDevicesTable).values(phone('a')),
          )
        })
      })
    })
  },
)
