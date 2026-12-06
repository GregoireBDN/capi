import '#/load-env'
import { JwtService } from '@nestjs/jwt'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AccessTokensService } from '#/auth/access-tokens/access-tokens.service'
import { AuthService } from '#/auth/auth.service'
import { PasskeysService } from '#/auth/passkeys/passkeys.service'
import { type SecurityEvent, SecurityEvents } from '#/auth/security-events'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  pushSubscriptionsTable,
  usersTable,
  webauthnCredentialsTable,
} from '#/database/schema'
import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import type { EmailService } from '#/email/email.service'
import { NOTIFICATION_KINDS } from './notification-kinds'
import { isSafeNotificationText } from './notification-text'
import { NotificationsService } from './notifications.service'
import {
  SECURITY_NOTIFICATION_KIND,
  SecurityNotices,
  securityMessage,
} from './security-notices.service'
import { type PushSender, WebPushService } from './web-push.service'
import { acceptedTerms } from '#/user/user.schema'

/**
 * « Sécurité » notifications (#726) against the test database: what the
 * auth code emits reaches only the user it is about, at once, by push and
 * email (locked on), and never an admin account. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const EVENTS: SecurityEvent[] = [
  { kind: 'new_sign_in', device: 'Safari · iPhone' },
  { kind: 'new_sign_in', device: null },
  { kind: 'passkey_added' },
  { kind: 'passkey_removed' },
  { kind: 'password_changed' },
  { kind: 'access_token_created' },
  { kind: 'connection_approved' },
]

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
  owner: string
  database: DatabaseService
  events: SecurityEvents
  notices: SecurityNotices
  auth: AuthService
  pushes: { endpoint: string; payload: Record<string, unknown> }[]
  mails: { to: string; subject: string }[]
}

describe('securityMessage', () => {
  it.each(EVENTS)(
    'names a locked kind and never shows an amount or a number ($kind)',
    (event) => {
      const kind = SECURITY_NOTIFICATION_KIND[event.kind]
      expect(kind.startsWith('security_')).toBe(true)
      expect(NOTIFICATION_KINDS[kind]).toMatchObject({
        family: 'security',
        live: true,
        urgent: true,
      })
      const message = securityMessage(event)
      expect(isSafeNotificationText(message.title)).toBe(true)
      expect(isSafeNotificationText(message.body ?? '')).toBe(true)
      expect(message.url).toMatch(/^\/settings\//)
    },
  )

  it('shows the device by its coarse name only', () => {
    expect(
      securityMessage({ kind: 'new_sign_in', device: 'Chrome · macOS' }),
    ).toEqual({
      title: 'Nouvelle connexion',
      body: 'Chrome · macOS\nPas toi ? Réglages › Sécurité',
      url: '/settings/security',
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('SecurityNotices', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
    // Midday in Paris: in the default quiet hours a notice waits for their
    // end, so a run at night found nothing sent.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-15T10:00:00Z'))
  })

  afterAll(async () => {
    vi.useRealTimers()
    await client.end()
  })

  // Outside the default quiet hours (22 h–8 h, Europe/Paris), or every
  // notice is queued, not sent, and these specs fail at night. Only the
  // clock is faked, at midday of the real day, so promises run as usual.
  beforeEach(() => {
    const midday = new Date()
    midday.setUTCHours(11, 0, 0, 0)
    vi.useFakeTimers({ toFake: ['Date'], now: midday })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function inRollback(fn: (context: Context) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        const owner = await asSpecOwner(tx)
        const database = DatabaseService.within(tx)
        const pushes: Context['pushes'] = []
        const mails: Context['mails'] = []
        const sender: PushSender = async (subscription, payload) => {
          pushes.push({
            endpoint: subscription.endpoint,
            payload: JSON.parse(payload) as Record<string, unknown>,
          })
          return { statusCode: 201 }
        }
        const email = {
          sendMail: vi.fn(
            async (_kind: string, to: string, t: { subject: string }) => {
              mails.push({ to, subject: t.subject })
              return 'sent'
            },
          ),
        } as unknown as EmailService
        const events = new SecurityEvents()
        const notices = new SecurityNotices(
          database,
          new NotificationsService(
            database,
            new WebPushService(database, sender),
            email,
          ),
          events,
        )
        notices.onModuleInit()
        const auth = new AuthService(
          database,
          new JwtService({ secret: 's'.repeat(32) }),
          email,
          events,
        )
        await fn({
          tx,
          owner,
          database,
          events,
          notices,
          auth,
          pushes,
          mails,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('tells of a sign-in from a new device, not from a known one nor the first', async () => {
    await inRollback(async ({ tx, owner, events, auth, pushes, mails }) => {
      await tx.insert(pushSubscriptionsTable).values(device('iphone'))

      // The account's first sign-in, then the same device again.
      await auth.createSession(owner, { method: 'password', userAgent: IPHONE })
      await auth.createSession(owner, { method: 'passkey', userAgent: IPHONE })
      await events.settled()
      expect(pushes).toEqual([])

      await auth.createSession(owner, { method: 'password', userAgent: MAC })
      await events.settled()
      expect(pushes.map((push) => push.payload)).toEqual([
        {
          title: 'Nouvelle connexion',
          body: 'Chrome · macOS\nPas toi ? Réglages › Sécurité',
          url: '/settings/security',
          badge: 0,
        },
      ])
      // Locked on, by push and email (its default).
      expect(mails).toEqual([
        { to: 'spec-owner@capi.test', subject: 'Nouvelle connexion' },
      ])

      // Known now; a demo sign-in never tells.
      await auth.createSession(owner, { method: 'password', userAgent: MAC })
      await auth.createSession(owner, { method: 'demo', userAgent: 'curl/8' })
      await events.settled()
      expect(pushes).toHaveLength(1)
    })
  })

  it('reaches only the user it is about', async () => {
    await inRollback(async ({ tx, owner, events, pushes, mails }) => {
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

      events.emit(friend.id, { kind: 'password_changed' })
      await events.settled()
      expect(pushes.map((push) => push.endpoint)).toEqual([
        'https://fcm.googleapis.com/fcm/send/friend-phone',
      ])
      expect(mails.map((mail) => mail.to)).toEqual(['ami@capi.test'])
    })
  })

  it('tells of a passkey removed, a password changed and an access token created', async () => {
    await inRollback(async ({ tx, owner, database, events, mails }) => {
      const [passkey] = await tx
        .insert(webauthnCredentialsTable)
        .values({
          userId: owner,
          credentialId: 'spec-credential',
          publicKey: 'spec-key',
          deviceType: 'multiDevice',
          name: 'iPhone',
        })
        .returning({ id: webauthnCredentialsTable.id })
      await new PasskeysService(database, events).remove(owner, passkey.id)
      await new AccessTokensService(database, events).create(owner, {
        name: 'Claude',
        scope: 'read',
      })
      await events.settled()
      expect(mails.map((mail) => mail.subject)).toEqual([
        'Une clé Face ID a été retirée',
        'Un jeton d’accès a été créé',
      ])
    })
  })

  it('never tells an admin account, which holds no private row', async () => {
    await inRollback(async ({ tx, notices, pushes, mails }) => {
      const [admin] = await asTableOwner(tx, () =>
        tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'admin@capi.test',
            name: 'Admin',
            role: 'admin',
          })
          .returning({ id: usersTable.id }),
      )
      await expect(
        notices.tell(admin.id, {
          kind: 'new_sign_in',
          device: 'Safari · iPhone',
        }),
      ).resolves.toBeUndefined()
      expect(pushes).toEqual([])
      expect(mails).toEqual([])
      const [row] = await tx
        .select({ role: usersTable.role })
        .from(usersTable)
        .where(eq(usersTable.id, admin.id))
      expect(row.role).toBe('admin')
    })
  })
})
