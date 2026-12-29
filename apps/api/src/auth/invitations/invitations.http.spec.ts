import { withProofOfWork } from '#/auth/proof-of-work/proof-of-work.testing'
import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/server'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { refreshTokensTable } from '#/auth/auth.schema'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import { SoftAuthenticator } from '#/auth/passkeys/testing/soft-authenticator'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import { EmailService } from '#/email/email.service'
import * as schema from '#/database/schema'
import { THROTTLE_LIMITS } from '#/throttle.config'
import { TERMS_VERSION } from '#/legal/terms-version'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { instanceClaimTable } from '#/auth/auth.schema'
import { invitationsTable } from './invitations.schema'

/**
 * Invitations (#546) through the real Nest + Fastify stack and the test
 * database: the admin invites, the invited user can't sign in, the sign-up
 * page uses the code once (password or passkey), every refusal is the same
 * 400. Each test runs in a rolled-back transaction; the link reaches a fake
 * mailbox, never the admin.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const PASSWORD = 'un mot de passe assez long'

interface World {
  tx: Db
  adminId: string
  /** The admin's session cookie. */
  admin: string
  /** A plain user's session cookie. */
  user: string
}

describe.skipIf(!process.env.DATABASE_URL)('Invitations (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let smtpOn = true
  let mailbox: { to: string; link: string }[] = []
  let welcomed: { to: string; name: string }[] = []
  let jwt: JwtService

  beforeAll(async () => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({
        get db() {
          if (!currentTx) throw new Error('No test transaction is open')
          return currentTx
        },
        ping: () => Promise.resolve(),
      })
      // The link reaches the invited person by email only: the fake mailbox
      // keeps it, as the test's only way to read a code (the email itself has
      // its own spec).
      .overrideProvider(EmailService)
      .useValue({
        get enabled() {
          return smtpOn
        },
        sendEmailVerification: () => Promise.resolve(),
        sendPasswordReset: () => Promise.resolve(),
        sendInvitation: (to: string, link: string) => {
          mailbox.push({ to, link })
          return Promise.resolve()
        },
        sendWelcome: (to: string, name: string) => {
          welcomed.push({ to, name })
          return Promise.resolve()
        },
      })
      .compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    )
    await app.register(fastifyCookie)
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    )
    app.setGlobalPrefix('api')
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
    jwt = app.get(JwtService, { strict: false })
  })

  afterAll(async () => {
    await app?.close()
    await client?.end()
  })

  let ipCounter = 0
  const nextIp = () => {
    ipCounter += 1
    return `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  function call(
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    {
      cookie,
      payload,
      ip,
    }: { cookie?: string; payload?: object; ip?: string } = {},
  ) {
    const remoteAddress = ip ?? nextIp()
    return withProofOfWork(app, url, payload).then((body) =>
      app.inject({
        method,
        url,
        remoteAddress,
        headers: cookie ? { cookie } : {},
        payload: body,
      }),
    )
  }

  const session = (sub: string) =>
    `token=${jwt.sign({ sub, auth_time: Math.floor(Date.now() / 1000) })}`

  async function inWorld(fn: (world: World) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        smtpOn = true
        mailbox = []
        welcomed = []
        const [admin, user] = await tx
          .insert(usersTable)
          .values([
            {
              ...acceptedTerms(),
              email: 'admin@example.test',
              name: 'Admin Test',
              passwordHash: 'synthetic-password-hash',
              role: 'admin',
              emailVerifiedAt: new Date(),
            },
            {
              ...acceptedTerms(),
              email: 'user@example.test',
              name: 'User Test',
              passwordHash: 'synthetic-password-hash',
              emailVerifiedAt: new Date(),
            },
          ])
          .returning({ id: usersTable.id })
        await fn({
          tx,
          adminId: admin.id,
          admin: session(admin.id),
          user: session(user.id),
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  async function invite(world: World, email = 'friend@example.test') {
    const res = await call('POST', '/api/invitations', {
      cookie: world.admin,
      payload: { name: 'Ami Fictif', email },
    })
    expect(res.statusCode, res.body).toBe(201)
    const body = res.json<{
      invitation: { id: string }
      emailed: boolean
    }>()
    return { ...body, code: lastCodeSentTo(email) }
  }

  function lastCodeSentTo(email: string) {
    const mail = [...mailbox].reverse().find((m) => m.to === email)
    if (!mail) throw new Error(`No invitation email to ${email}`)
    return decodeURIComponent(mail.link.split('#code=')[1])
  }

  const accept = (payload: object, ip?: string) =>
    call('POST', '/api/auth/invitation/accept', { payload, ip })

  describe('invite', () => {
    it('creates the invitation without SMTP, says it was not emailed, and never shows the link', async () => {
      await inWorld(async (world) => {
        smtpOn = false
        const res = await call('POST', '/api/invitations', {
          cookie: world.admin,
          payload: { name: 'Ami Fictif', email: 'nosmtp@example.test' },
        })
        expect(res.statusCode).toBe(201)
        expect(res.json<{ emailed: boolean }>().emailed).toBe(false)
        expect(res.body).not.toContain('code=')
        expect(mailbox).toEqual([])
      })
    })

    it('creates an invited user that cannot sign in, and emails the link only to them', async () => {
      await inWorld(async (world) => {
        const res = await call('POST', '/api/invitations', {
          cookie: world.admin,
          payload: { name: 'Ami Fictif', email: 'friend@example.test' },
        })
        expect(res.statusCode).toBe(201)
        // The admin never gets the link or the code.
        expect(Object.keys(res.json())).toEqual(['invitation', 'emailed'])
        expect(res.json<{ emailed: boolean }>().emailed).toBe(true)
        expect(res.body).not.toContain('code=')
        const [mail] = mailbox
        expect(mail.to).toBe('friend@example.test')
        expect(mail.link).toMatch(/\/inscription#code=/)
        const code = lastCodeSentTo('friend@example.test')
        expect(res.body).not.toContain(code)

        const [friend] = await world.tx
          .select()
          .from(usersTable)
          .where(eq(usersTable.email, 'friend@example.test'))
        expect(friend).toMatchObject({
          status: 'invited',
          role: 'user',
          passwordHash: null,
        })
        // Only the code's hash is stored.
        const [row] = await world.tx.select().from(invitationsTable)
        expect(row.codeHash).not.toContain(code)
        expect(row.invitedBy).toBe(world.adminId)
        expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeCloseTo(
          7 * 24 * 3600 * 1000,
          -4,
        )

        const login = await call('POST', '/api/auth/login', {
          payload: { email: 'friend@example.test', password: PASSWORD },
        })
        expect(login.statusCode).toBe(401)
        // The database refuses a session for them, whatever the write path.
        await expect(
          world.tx.transaction((sp) =>
            sp.insert(refreshTokensTable).values({
              userId: friend.id,
              familyId: crypto.randomUUID(),
              tokenHash: 'synthetic-hash',
              expiresAt: new Date(Date.now() + 60_000),
            }),
          ),
        ).rejects.toThrow()
      })
    })

    it('refuses an email already used', async () => {
      await inWorld(async (world) => {
        const res = await call('POST', '/api/invitations', {
          cookie: world.admin,
          payload: { name: 'Doublon', email: 'user@example.test' },
        })
        expect(res.statusCode).toBe(409)
      })
    })

    it('answers 404 to anyone but the admin, and 401 signed out', async () => {
      await inWorld(async (world) => {
        const { invitation } = await invite(world)
        for (const [method, url] of [
          ['GET', '/api/invitations'],
          ['POST', '/api/invitations'],
          ['POST', `/api/invitations/${invitation.id}/resend`],
          ['DELETE', `/api/invitations/${invitation.id}`],
        ] as const) {
          const res = await call(method, url, {
            cookie: world.user,
            payload: method === 'POST' ? {} : undefined,
          })
          expect(res.statusCode, `${method} ${url}`).toBe(404)
          expect((await call(method, url)).statusCode).toBe(401)
        }
      })
    })

    it('lists pending invitations without their code', async () => {
      await inWorld(async (world) => {
        const { code, invitation } = await invite(world)
        const res = await call('GET', '/api/invitations', {
          cookie: world.admin,
        })
        expect(res.json()).toEqual([
          expect.objectContaining({
            id: invitation.id,
            name: 'Ami Fictif',
            email: 'friend@example.test',
            state: 'pending',
          }),
        ])
        expect(res.body).not.toContain(code)
      })
    })
  })

  describe('sign-up', () => {
    it.each([
      [undefined, true],
      [true, true],
      [false, false],
    ])('invited with tester %s: tester %s (#1523)', async (asked, tester) => {
      await inWorld(async (world) => {
        const res = await call('POST', '/api/invitations', {
          cookie: world.admin,
          payload: {
            name: 'Ami Fictif',
            email: 'friend@example.test',
            ...(asked === undefined ? {} : { tester: asked }),
          },
        })
        expect(res.statusCode, res.body).toBe(201)
        const code = lastCodeSentTo('friend@example.test')
        const preview = await call('POST', '/api/auth/invitation', {
          payload: { code },
        })
        expect(preview.json<{ tester: boolean }>().tester).toBe(tester)
        await accept({ code, name: 'Ami', password: PASSWORD })
        const [friend] = await world.tx
          .select({ testerSince: usersTable.testerSince })
          .from(usersTable)
          .where(eq(usersTable.email, 'friend@example.test'))
        expect(friend.testerSince !== null).toBe(tester)
      })
    })

    it('shows the invitation, then finishes the account with a password', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        const preview = await call('POST', '/api/auth/invitation', {
          payload: { code },
        })
        expect(preview.statusCode).toBe(200)
        expect(preview.json()).toEqual({
          email: 'friend@example.test',
          name: 'Ami Fictif',
          invitedBy: 'Admin Test',
          tester: true,
        })

        const res = await accept({ code, name: 'Ami', password: PASSWORD })
        expect(res.statusCode, res.body).toBe(201)
        expect(res.cookies.map((c) => c.name)).toEqual(
          expect.arrayContaining(['token']),
        )
        const [friend] = await world.tx
          .select()
          .from(usersTable)
          .where(eq(usersTable.email, 'friend@example.test'))
        expect(friend).toMatchObject({ status: 'active', name: 'Ami' })
        expect(friend.emailVerifiedAt).not.toBeNull()
        // Accepting the invitation accepts the current terms (#761).
        expect(friend.termsVersion).toBe(TERMS_VERSION)
        expect(friend.termsAcceptedAt).not.toBeNull()
        // #678: the welcome email, once, to the new account.
        expect(welcomed).toEqual([{ to: 'friend@example.test', name: 'Ami' }])

        const login = await call('POST', '/api/auth/login', {
          payload: { email: 'friend@example.test', password: PASSWORD },
        })
        expect(login.statusCode).toBe(200)
        // Used once: the same code is refused now.
        expect(
          (await accept({ code, name: 'Ami', password: PASSWORD })).statusCode,
        ).toBe(400)
        // And no longer listed.
        const list = await call('GET', '/api/invitations', {
          cookie: world.admin,
        })
        expect(list.json()).toEqual([])
      })
    })

    it('finishes the account with a passkey only', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        const options = await call(
          'POST',
          '/api/auth/invitation/passkey-options',
          { payload: { code } },
        )
        expect(options.statusCode).toBe(200)
        const creation = options.json<PublicKeyCredentialCreationOptionsJSON>()
        expect(creation.user.name).toBe('friend@example.test')
        const authenticator = new SoftAuthenticator()
        const res = await accept({
          code,
          name: 'Ami',
          passkey: authenticator.register(creation),
          passkeyName: 'iPhone',
        })
        expect(res.statusCode, res.body).toBe(201)
        const [friend] = await world.tx
          .select()
          .from(usersTable)
          .where(eq(usersTable.email, 'friend@example.test'))
        expect(friend).toMatchObject({ status: 'active', passwordHash: null })
        const passkeys = await world.tx
          .select()
          .from(webauthnCredentialsTable)
          .where(eq(webauthnCredentialsTable.userId, friend.id))
        expect(passkeys).toHaveLength(1)
        expect(passkeys[0].name).toBe('iPhone')
      })
    })

    it('needs a password or a passkey', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        const res = await accept({ code, name: 'Ami' })
        expect(res.statusCode).toBe(400)
        // Nothing was spent.
        expect(
          (await accept({ code, name: 'Ami', password: PASSWORD })).statusCode,
        ).toBe(201)
      })
    })

    it('gives the same 400 for a wrong, expired, revoked or used code', async () => {
      await inWorld(async (world) => {
        const refusals: string[] = []
        const check = async (code: string) => {
          const preview = await call('POST', '/api/auth/invitation', {
            payload: { code },
          })
          const res = await accept({ code, name: 'Ami', password: PASSWORD })
          expect(preview.statusCode).toBe(400)
          expect(res.statusCode).toBe(400)
          refusals.push(
            JSON.stringify(preview.json<{ message: unknown }>().message),
            JSON.stringify(res.json<{ message: unknown }>().message),
          )
        }

        await check('pas-un-vrai-code')

        const expired = await invite(world, 'expired@example.test')
        await world.tx
          .update(invitationsTable)
          .set({ expiresAt: new Date(Date.now() - 1000) })
          .where(eq(invitationsTable.id, expired.invitation.id))
        await check(expired.code)

        const resent = await invite(world, 'resent@example.test')
        const again = await call(
          'POST',
          `/api/invitations/${resent.invitation.id}/resend`,
          { cookie: world.admin },
        )
        expect(again.statusCode).toBe(200)
        await check(resent.code)
        // The new code works.
        expect(again.body).not.toContain('code=')
        const newCode = lastCodeSentTo('resent@example.test')
        expect(
          (await accept({ code: newCode, name: 'Ami', password: PASSWORD }))
            .statusCode,
        ).toBe(201)
        await check(newCode)

        expect(new Set(refusals)).toEqual(
          new Set([JSON.stringify(['Invalid or expired invitation'])]),
        )
      })
    })

    it('is rate limited like register', async () => {
      await inWorld(async () => {
        const ip = nextIp()
        const statuses: number[] = []
        for (let i = 0; i <= THROTTLE_LIMITS.invitation; i++) {
          const res = await call('POST', '/api/auth/invitation', {
            payload: { code: 'pas-un-vrai-code' },
            ip,
          })
          statuses.push(res.statusCode)
        }
        expect(statuses.at(-1)).toBe(429)
      })
    })
  })

  describe('cancel', () => {
    it('deletes the invited user with the invitation', async () => {
      await inWorld(async (world) => {
        const { invitation, code } = await invite(world)
        const res = await call('DELETE', `/api/invitations/${invitation.id}`, {
          cookie: world.admin,
        })
        expect(res.statusCode).toBe(204)
        const users = await world.tx
          .select()
          .from(usersTable)
          .where(eq(usersTable.email, 'friend@example.test'))
        expect(users).toEqual([])
        expect(
          (await accept({ code, name: 'Ami', password: PASSWORD })).statusCode,
        ).toBe(400)
        // Gone: a second cancel is a 404.
        expect(
          (
            await call('DELETE', `/api/invitations/${invitation.id}`, {
              cookie: world.admin,
            })
          ).statusCode,
        ).toBe(404)
      })
    })
  })

  describe('first account', () => {
    it("is the owner's, with a separate admin account that holds nothing (#704)", async () => {
      await db
        .transaction(async (tx) => {
          currentTx = tx
          // An empty instance, as on first boot (rolled back below): no
          // user, and none ever (#547).
          await tx.delete(usersTable)
          await tx.delete(instanceClaimTable)
          const res = await call('POST', '/api/auth/register', {
            payload: {
              email: 'first@example.test',
              name: 'Premier',
              password: PASSWORD,
            },
          })
          expect(res.statusCode, res.body).toBe(201)
          const created = await tx
            .select({
              email: usersTable.email,
              role: usersTable.role,
              status: usersTable.status,
              passwordHash: usersTable.passwordHash,
              termsVersion: usersTable.termsVersion,
              termsAcceptedAt: usersTable.termsAcceptedAt,
            })
            .from(usersTable)
            .orderBy(usersTable.role)
          // Signing up accepts the current terms (#761), on both accounts.
          const terms = {
            termsVersion: TERMS_VERSION,
            termsAcceptedAt: expect.any(Date),
          }
          expect(created).toMatchObject([
            {
              email: 'first+admin@example.test',
              role: 'admin',
              status: 'active',
              ...terms,
            },
            {
              email: 'first@example.test',
              role: 'user',
              status: 'active',
              ...terms,
            },
          ])
          // The same password signs in to both.
          expect(created[0].passwordHash).toBe(created[1].passwordHash)
          // The default categories went to the owner's account only.
          const owners = await tx.execute<{ user_id: string; email: string }>(
            sql`select distinct c.user_id, u.email from categories c join users u on u.id = c.user_id`,
          )
          expect(owners.map((row) => row.email)).toEqual(['first@example.test'])
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    })
  })
})
