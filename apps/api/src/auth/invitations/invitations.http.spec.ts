import { withProofOfWork } from '#/auth/proof-of-work/proof-of-work.testing'
import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/server'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { AUTH_ERRORS, SIGN_UP_AGAIN_MS } from '#/auth/auth.constants'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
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
import { LOCK_AT_ATTEMPT } from '#/auth/sign-in-lockout'
import { InvitationSignUpService } from './invitation-sign-up.service'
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
  let toVerify: { to: string; link: string }[] = []
  let resetLinks: string[] = []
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
        sendEmailVerification: (to: string, link: string) => {
          toVerify.push({ to, link })
          return Promise.resolve()
        },
        sendPasswordReset: (_to: string, link: string) => {
          resetLinks.push(link)
          return Promise.resolve()
        },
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
        toVerify = []
        resetLinks = []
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
        expect(Object.keys(res.json())).toEqual([
          'invitation',
          'emailed',
          'link',
        ])
        expect(res.json<{ link: string | null }>().link).toBeNull()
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
          installUrl: null,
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
        // Used once: the same code makes no other account.
        expect(
          (await accept({ code, name: 'Ami', password: `${PASSWORD} bis` }))
            .statusCode,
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
          (
            await accept({
              code: newCode,
              name: 'Ami',
              password: `${PASSWORD} bis`,
            })
          ).statusCode,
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

  describe('the same sign-up sent again, its answer lost (#1916)', () => {
    const SAME = { name: 'Ami', password: PASSWORD }

    it('gets into the account just made, without making another', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        const { length: before } = await world.tx.select().from(usersTable)
        expect((await accept({ code, ...SAME })).statusCode).toBe(201)
        const again = await accept({ code, ...SAME })
        expect(again.statusCode, again.body).toBe(201)
        const cookie = again.cookies
          .map((c) => `${c.name}=${c.value}`)
          .join('; ')
        const me = await call('GET', '/api/auth/me', { cookie })
        expect(me.json()).toMatchObject({ email: 'friend@example.test' })
        // Its data key too: the text it writes is not locked (#745).
        expect(again.cookies.map((c) => c.name)).toContain('data_key')
        expect(welcomed).toHaveLength(1)
        expect(await world.tx.select().from(usersTable)).toHaveLength(before)
      })
    })

    it('opens nothing to whoever holds the link without the password', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        await accept({ code, ...SAME })
        const wrong = await accept({
          code,
          ...SAME,
          password: `${PASSWORD} bis`,
        })
        const unknown = await accept({ code: 'pas-un-vrai-code', ...SAME })
        expect(wrong.statusCode).toBe(400)
        expect(wrong.cookies).toEqual([])
        const message = (res: typeof wrong) =>
          res.json<{ message: unknown }>().message
        expect(message(wrong)).toEqual(message(unknown))
        // Looking at the code shows nothing of the account either.
        const preview = await call('POST', '/api/auth/invitation', {
          payload: { code },
        })
        expect(preview.statusCode).toBe(400)
      })
    })

    it('is under the lockout of the sign-in (#565)', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        await accept({ code, ...SAME })
        const statuses: number[] = []
        for (let i = 0; i < LOCK_AT_ATTEMPT; i++) {
          const password = `mauvais mot de passe ${i}`
          statuses.push((await accept({ code, ...SAME, password })).statusCode)
        }
        expect(statuses).toContain(429)
        // Even the right password waits then.
        expect((await accept({ code, ...SAME })).statusCode).toBe(429)
      })
    })

    it('stops after the first minutes, and for a suspended account', async () => {
      await inWorld(async (world) => {
        const { code } = await invite(world)
        await accept({ code, ...SAME })
        const friend = eq(usersTable.email, 'friend@example.test')
        await world.tx
          .update(usersTable)
          .set({ disabledAt: new Date() })
          .where(friend)
        expect((await accept({ code, ...SAME })).statusCode).toBe(400)
        await world.tx
          .update(usersTable)
          .set({ disabledAt: null })
          .where(friend)
        expect((await accept({ code, ...SAME })).statusCode).toBe(201)
        const later = new Date(Date.now() + SIGN_UP_AGAIN_MS)
        await expect(
          app
            .get(InvitationSignUpService, { strict: false })
            .accept({ code, ...SAME }, undefined, later),
        ).rejects.toThrow(AUTH_ERRORS.INVALID_INVITATION)
      })
    })
  })

  describe('a link to share (#1693)', () => {
    async function share(world: World, extra: object = {}) {
      const res = await call('POST', '/api/invitations', {
        cookie: world.admin,
        payload: { name: ' Camille ', ...extra },
      })
      expect(res.statusCode, res.body).toBe(201)
      const body = res.json<{ invitation: { id: string }; link: string }>()
      return { ...body, code: codeOf(body.link), raw: res.body }
    }
    const codeOf = (link: string) =>
      decodeURIComponent(link.split('/inscription#code=')[1])
    const guest = { name: 'Camille', password: PASSWORD }
    const EMAIL = 'camille@example.test'

    it('answers the link once, makes no user and sends no email', async () => {
      await inWorld(async (world) => {
        const { invitation, code } = await share(world)
        expect(invitation).toMatchObject({
          name: 'Camille',
          email: null,
          shared: true,
          state: 'pending',
        })
        expect(mailbox).toEqual([])
        const [row] = await world.tx.select().from(invitationsTable)
        expect(row).toMatchObject({ userId: null, firstName: 'Camille' })
        expect(JSON.stringify(row)).not.toContain(code)
        for (const url of ['/api/invitations', '/api/admin/users']) {
          const list = await call('GET', url, { cookie: world.admin })
          expect(list.body).toContain('Camille')
          expect(list.body).not.toContain(code)
        }
      })
    })

    it('makes the account of the email the guest gives, still to verify', async () => {
      await inWorld(async (world) => {
        const { code } = await share(world)
        const preview = await call('POST', '/api/auth/invitation', {
          payload: { code },
        })
        expect(preview.json()).toEqual({
          email: null,
          name: 'Camille',
          invitedBy: 'Admin Test',
          tester: true,
          installUrl: null,
        })
        // Looking, as a chat's preview might, spends nothing.
        expect((await accept({ code, ...guest })).statusCode).toBe(400)

        const res = await accept({ code, ...guest, email: EMAIL })
        expect(res.statusCode, res.body).toBe(201)
        const cookie = res.cookies.map((c) => `${c.name}=${c.value}`).join('; ')
        const read = async () => {
          const [user] = await world.tx
            .select()
            .from(usersTable)
            .where(eq(usersTable.email, EMAIL))
          return user
        }
        expect(await read()).toMatchObject({
          status: 'active',
          name: 'Camille',
          emailVerifiedAt: null,
          testerSince: expect.any(Date),
        })
        expect(welcomed).toEqual([])
        expect(toVerify).toHaveLength(1)
        expect(toVerify[0].to).toBe(EMAIL)
        const accounts = () => call('GET', '/api/accounts', { cookie })
        expect((await accounts()).statusCode).toBe(403)

        // The emailed link alone proves nothing (#1747): the guest typed the
        // address, so it counts only from the account's own session.
        const token = toVerify[0].link.split('token=')[1]
        const verify = (session?: string) =>
          call('POST', '/api/auth/verify-email', {
            payload: { token },
            cookie: session,
          })
        for (const session of [undefined, world.admin]) {
          const refused = await verify(session)
          expect(refused.statusCode).toBe(401)
          expect(refused.body).toContain(AUTH_ERRORS.SIGN_IN_TO_VERIFY)
        }
        expect((await read()).emailVerifiedAt).toBeNull()
        expect((await accounts()).statusCode).toBe(403)

        expect((await verify(cookie)).statusCode).toBe(200)
        expect((await read()).emailVerifiedAt).not.toBeNull()
        expect((await accounts()).statusCode).toBe(200)
        // Used once: only the same address gets in again (#1916).
        const again = { code, ...guest, email: 'autre@example.test' }
        expect((await accept(again)).statusCode).toBe(400)
        expect((await accept({ code, ...guest })).statusCode).toBe(400)
        const same = { code, ...guest, email: EMAIL.toUpperCase() }
        expect((await accept(same)).statusCode).toBe(201)
      })
    })

    it('takes a passkey, and another address before the end', async () => {
      await inWorld(async (world) => {
        const { code } = await share(world, { tester: false })
        const options = (email?: string) =>
          call('POST', '/api/auth/invitation/passkey-options', {
            payload: { code, email },
          })
        expect((await options()).statusCode).toBe(400)
        expect((await options('faute@example.test')).statusCode).toBe(200)
        const creation = (
          await options(EMAIL)
        ).json<PublicKeyCredentialCreationOptionsJSON>()
        expect(creation.user.name).toBe(EMAIL)
        const res = await accept({
          code,
          name: 'Camille',
          email: EMAIL,
          passkey: new SoftAuthenticator().register(creation),
        })
        expect(res.statusCode, res.body).toBe(201)
        const users = await world.tx
          .select({ email: usersTable.email, tester: usersTable.testerSince })
          .from(usersTable)
          .where(eq(usersTable.name, 'Camille'))
        expect(users).toEqual([{ email: EMAIL, tester: null }])
      })
    })

    it('leaves nothing of the guest once the address takes the account by a reset (#1747)', async () => {
      await inWorld(async (world) => {
        const { code } = await share(world)
        const creation = (
          await call('POST', '/api/auth/invitation/passkey-options', {
            payload: { code, email: EMAIL },
          })
        ).json<PublicKeyCredentialCreationOptionsJSON>()
        const res = await accept({
          code,
          name: 'Camille',
          email: EMAIL,
          passkey: new SoftAuthenticator().register(creation),
        })
        expect(res.statusCode, res.body).toBe(201)
        const [user] = await world.tx
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.email, EMAIL))
        await world.tx.insert(personalAccessTokensTable).values({
          userId: user.id,
          name: 'Before',
          tokenHash: 'a'.repeat(64),
          tokenPrefix: 'fin_pat_aaaa',
          scope: 'read',
        })
        const left = async () => ({
          passkeys: (
            await world.tx
              .select({ id: webauthnCredentialsTable.id })
              .from(webauthnCredentialsTable)
              .where(eq(webauthnCredentialsTable.userId, user.id))
          ).length,
          tokens: (
            await world.tx
              .select({ id: personalAccessTokensTable.id })
              .from(personalAccessTokensTable)
              .where(
                and(
                  eq(personalAccessTokensTable.userId, user.id),
                  isNull(personalAccessTokensTable.revokedAt),
                ),
              )
          ).length,
        })
        expect(await left()).toEqual({ passkeys: 1, tokens: 1 })

        // The address's owner, who never opened the link to verify.
        await call('POST', '/api/auth/forgot-password', {
          payload: { email: EMAIL },
        })
        await vi.waitFor(() => expect(resetLinks).toHaveLength(1))
        const reset = await call('POST', '/api/auth/reset-password', {
          payload: {
            token: resetLinks[0].split('token=')[1],
            password: `${PASSWORD} neuf`,
            loseEncryptedText: true,
          },
        })
        expect(reset.statusCode, reset.body).toBe(200)
        expect(await left()).toEqual({ passkeys: 0, tokens: 0 })
      })
    })

    it('answers a used address like a wrong code, and stays usable', async () => {
      await inWorld(async (world) => {
        const { code } = await share(world)
        const message = (res: { json: <T>() => T }) =>
          res.json<{ message: unknown }>().message
        const wrong = await accept({ code: 'faux', ...guest, email: EMAIL })
        for (const email of ['user@example.test', 'USER@example.test']) {
          const taken = await accept({ code, ...guest, email })
          expect(taken.statusCode).toBe(400)
          expect(message(taken)).toEqual(message(wrong))
        }
        const res = await accept({ code, ...guest, email: EMAIL })
        expect(res.statusCode).toBe(201)
      })
    })

    it('gives a new link, and the old one stops', async () => {
      await inWorld(async (world) => {
        const { invitation, code } = await share(world)
        const res = await call(
          'POST',
          `/api/invitations/${invitation.id}/resend`,
          { cookie: world.admin },
        )
        expect(res.statusCode, res.body).toBe(200)
        const { link } = res.json<{ link: string }>()
        const attempt = { ...guest, email: EMAIL }
        expect((await accept({ code, ...attempt })).statusCode).toBe(400)
        // Given an address then renewed: still the same guest.
        const renewed = codeOf(link)
        await call('POST', '/api/auth/invitation/passkey-options', {
          payload: { code: renewed, email: EMAIL },
        })
        const [live] = (
          await call('GET', '/api/invitations', { cookie: world.admin })
        ).json<{ id: string; shared: boolean }[]>()
        expect(live).toMatchObject({ id: invitation.id, shared: true })
        const last = await call('POST', `/api/invitations/${live.id}/resend`, {
          cookie: world.admin,
        })
        const code3 = codeOf(last.json<{ link: string }>().link)
        const done = await accept({ code: code3, ...attempt })
        expect(done.statusCode, done.body).toBe(201)
      })
    })

    it('stops once cancelled, with or without its guest', async () => {
      await inWorld(async (world) => {
        for (const claimed of [false, true]) {
          const { invitation, code } = await share(world)
          if (claimed) {
            await call('POST', '/api/auth/invitation/passkey-options', {
              payload: { code, email: EMAIL },
            })
          }
          const res = await call(
            'DELETE',
            `/api/invitations/${invitation.id}`,
            {
              cookie: world.admin,
            },
          )
          expect(res.statusCode).toBe(204)
          const after = await accept({ code, ...guest, email: EMAIL })
          expect(after.statusCode).toBe(400)
        }
        expect(await world.tx.select().from(invitationsTable)).toEqual([])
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
