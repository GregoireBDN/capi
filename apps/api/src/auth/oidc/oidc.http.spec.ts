import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { refreshTokensTable } from '#/auth/auth.schema'
import { SignInFailures } from '#/auth/proof-of-work/sign-in-failures'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { userIdentitiesTable } from './oidc.schema'
import { OidcService } from './oidc.service'
import {
  OIDC_FETCH,
  OIDC_PROVIDERS_CONFIG,
  type OidcProviderConfig,
} from './providers'

/**
 * Sign in with Google (#896, ADR 0012) through the real Nest + Fastify
 * stack on the test database, Google played by a fake token endpoint and
 * key set: PKCE, `state` and `nonce` checked and used once, an unlinked
 * Google account refused without a word about emails, the password still
 * needed to open the session, linking and unlinking under a fresh session,
 * never the admin. Synthetic users only; each test rolls back.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const EMAIL = 'owner@example.test'
const PASSWORD = 'synthetic-password-1'
const SUB = '100000000000000000001'

const PROVIDER: OidcProviderConfig = {
  id: 'google',
  clientId: 'client.test',
  clientSecret: 'secret.test',
  authorizationEndpoint: 'https://idp.test/auth',
  tokenEndpoint: 'https://idp.test/token',
  jwksUri: 'https://idp.test/certs',
  issuers: ['https://accounts.google.com'],
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const KID = 'test-key'

function idToken(claims: Record<string, unknown>): string {
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' }),
  ).toString('base64url')
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const signature = sign(
    'RSA-SHA256',
    Buffer.from(`${header}.${payload}`),
    privateKey,
  ).toString('base64url')
  return `${header}.${payload}.${signature}`
}

/** What the fake Google answers to the next code, and what it was sent. */
const google = {
  claims: (nonce: string): Record<string, unknown> => ({
    iss: 'https://accounts.google.com',
    aud: PROVIDER.clientId,
    sub: SUB,
    email_verified: true,
    nonce,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
  }),
  override: {} as Record<string, unknown>,
  lastVerifier: undefined as string | undefined,
  nonce: undefined as string | undefined,
}

const fakeFetch = (async (
  input: string | URL | Request,
  init?: RequestInit,
) => {
  const url = String(input)
  if (url === PROVIDER.jwksUri) {
    const jwk = publicKey.export({ format: 'jwk' })
    return Response.json({
      keys: [{ ...jwk, kid: KID, use: 'sig', alg: 'RS256' }],
    })
  }
  if (url === PROVIDER.tokenEndpoint) {
    const form = new URLSearchParams(String(init?.body))
    if (form.get('code') !== 'good-code')
      return Response.json({ error: 'invalid_grant' }, { status: 400 })
    google.lastVerifier = form.get('code_verifier') ?? undefined
    return Response.json({
      id_token: idToken({
        ...google.claims(google.nonce!),
        ...google.override,
      }),
    })
  }
  throw new Error(`unexpected fetch ${url}`)
}) as typeof fetch

describe.skipIf(!process.env.DATABASE_URL)('Sign in with Google (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let passwordHash: string
  let oidc: OidcService
  const wasRequired = env.secondFactorRequired

  beforeAll(async () => {
    env.secondFactorRequired = false
    passwordHash = await bcrypt.hash(PASSWORD, 4)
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
        asOwner: () => Promise.resolve(),
      })
      .overrideProvider(EmailService)
      .useValue({ sendSignInLocked: () => Promise.resolve() })
      .overrideProvider(OIDC_PROVIDERS_CONFIG)
      .useValue({ google: PROVIDER })
      .overrideProvider(OIDC_FETCH)
      .useValue(fakeFetch)
      // The proof of work after a failure has its own spec (#567).
      .overrideProvider(SignInFailures)
      .useValue({ proofRequired: () => false, record: () => undefined })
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
    oidc = app.get(OidcService)
  })

  afterAll(async () => {
    env.secondFactorRequired = wasRequired
    await app?.close()
    await client?.end()
  })

  let ipCounter = 0
  const nextIp = () => {
    ipCounter += 1
    return `198.19.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  const call = (
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    { cookie, payload }: { cookie?: string; payload?: object } = {},
  ) =>
    app.inject({
      method,
      url,
      remoteAddress: nextIp(),
      headers: cookie ? { cookie } : {},
      payload,
    })

  const lastCookie = (
    res: { cookies: { name: string; value: string }[] },
    name: string,
  ) => res.cookies.filter((c) => c.name === name).at(-1)?.value

  async function withUser(
    fn: (ctx: { id: string; tx: Db }) => Promise<void>,
    role: 'user' | 'admin' = 'user',
  ) {
    google.override = {}
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [user] = await tx
          .insert(usersTable)
          .values({
            email: EMAIL,
            name: 'Owner Test',
            passwordHash,
            emailVerifiedAt: new Date(),
            role,
            ...acceptedTerms(),
          })
          .returning({ id: usersTable.id })
        await fn({ id: user!.id, tx })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  const linkDirectly = (tx: Db, userId: string, sub = SUB) =>
    tx.insert(userIdentitiesTable).values({
      userId,
      provider: 'google',
      subjectKey: oidc.subjectKey('google', sub),
    })

  /** Goes to Google: the flow cookie and the page Google is asked for. */
  async function startSignIn() {
    const res = await call('GET', '/api/auth/oidc/google/start')
    expect(res.statusCode).toBe(302)
    const url = new URL(res.headers.location as string)
    google.nonce = url.searchParams.get('nonce')!
    return { flow: lastCookie(res, 'oidc_flow')!, url }
  }

  const back = (flow: string, query: string) =>
    call('GET', `/api/auth/oidc/google/callback?${query}`, {
      cookie: `oidc_flow=${flow}`,
    })

  describe('sign-in', () => {
    it('asks Google for openid only, with PKCE S256, state and nonce', async () => {
      await withUser(async () => {
        const { flow, url } = await startSignIn()
        expect(flow).toBeTruthy()
        expect(url.origin + url.pathname).toBe(PROVIDER.authorizationEndpoint)
        expect(url.searchParams.get('scope')).toBe('openid')
        expect(url.searchParams.get('response_type')).toBe('code')
        expect(url.searchParams.get('code_challenge_method')).toBe('S256')
        expect(url.searchParams.get('redirect_uri')).toBe(
          `${new URL(env.APP_URL).origin}/api/auth/oidc/google/callback`,
        )
        expect(url.searchParams.get('state')).toMatch(/^[\w-]{43}$/)
        // The verifier never leaves the server: only its hash.
        expect(url.toString()).not.toContain(flow)
      })
    })

    it('signs in a linked account only once the password opens it', async () => {
      await withUser(async ({ id, tx }) => {
        await linkDirectly(tx, id)
        const { flow, url } = await startSignIn()
        const res = await back(
          flow,
          `code=good-code&state=${url.searchParams.get('state')}`,
        )
        expect(res.statusCode).toBe(302)
        expect(res.headers.location).toBe('/auth?etape=google')
        // The verifier sent with the code matches the challenge.
        expect(
          createHash('sha256').update(google.lastVerifier!).digest('base64url'),
        ).toBe(url.searchParams.get('code_challenge'))
        // No session from Google alone (ADR 0012).
        expect(lastCookie(res, 'token')).toBeUndefined()
        const step = lastCookie(res, 'oidc_step')!
        expect(step).toBeTruthy()

        const wrong = await call('POST', '/api/auth/oidc/password', {
          cookie: `oidc_step=${step}`,
          payload: { password: 'not-the-password' },
        })
        expect(wrong.statusCode).toBe(401)

        const open = await call('POST', '/api/auth/oidc/password', {
          cookie: `oidc_step=${step}`,
          payload: { password: PASSWORD },
        })
        expect(open.statusCode, open.body).toBe(200)
        expect(lastCookie(open, 'token')).toBeTruthy()
        const [session] = await tx
          .select({ method: refreshTokensTable.signInMethod })
          .from(refreshTokensTable)
          .where(eq(refreshTokensTable.userId, id))
        expect(session?.method).toBe('google')
        const [identity] = await tx.select().from(userIdentitiesTable)
        expect(identity?.lastUsedAt).toBeInstanceOf(Date)
        // The sub is never stored in clear.
        expect(JSON.stringify(identity)).not.toContain(SUB)

        // The step opens one session only.
        const again = await call('POST', '/api/auth/oidc/password', {
          cookie: `oidc_step=${step}`,
          payload: { password: PASSWORD },
        })
        expect(again.statusCode).toBe(401)
      })
    })

    describe('from the phone app (#1332)', () => {
      const verifier = 'v'.repeat(43)
      const app = createHash('sha256').update(verifier).digest('base64url')

      /** Google said yes: the address the app comes back with. */
      async function comeBack(query = 'code=good-code') {
        const start = await call(
          'GET',
          `/api/auth/oidc/google/start?app=${app}`,
        )
        const url = new URL(start.headers.location as string)
        google.nonce = url.searchParams.get('nonce')!
        const res = await back(
          lastCookie(start, 'oidc_flow')!,
          `${query}&state=${url.searchParams.get('state')}`,
        )
        expect(lastCookie(res, 'oidc_step')).toBeUndefined()
        return new URL(res.headers.location as string)
      }

      const open = (payload: object, cookie?: string) =>
        call('POST', '/api/auth/oidc/password', {
          cookie,
          payload: { password: PASSWORD, ...payload },
        })

      it('opens with the step, the secret it kept and the password', async () => {
        await withUser(async ({ id, tx }) => {
          await linkDirectly(tx, id)
          const landing = await comeBack()
          expect(landing.href).toMatch(/^capi:\/\/connexion\?etape=/)
          const step = landing.searchParams.get('etape')!
          const res = await open({ step, verifier })
          expect(res.statusCode, res.body).toBe(200)
          expect(lastCookie(res, 'token')).toBeTruthy()
          expect((await open({ step, verifier })).statusCode).toBe(401)
        })
      })

      it('refuses a step taken by another app: no secret, or not its own', async () => {
        await withUser(async ({ id, tx }) => {
          await linkDirectly(tx, id)
          const step = (await comeBack()).searchParams.get('etape')!
          for (const res of [
            await open({ step }),
            await open({ step, verifier: 'w'.repeat(43) }),
            await open({}, `oidc_step=${step}`),
          ]) {
            expect(res.statusCode).toBe(401)
            expect(lastCookie(res, 'token')).toBeUndefined()
          }
        })
      })

      it('comes back to the app without a step when Google has nothing', async () => {
        await withUser(async () => {
          expect((await comeBack()).href).toBe(
            'capi://connexion?google=inconnu',
          )
          expect((await comeBack('error=access_denied')).href).toBe(
            'capi://connexion?google=erreur',
          )
        })
      })

      it('refuses anything but a SHA-256 to start with', async () => {
        const res = await call('GET', '/api/auth/oidc/google/start?app=short')
        expect(res.statusCode).toBe(400)
      })
    })

    it('refuses the password step without Google first', async () => {
      await withUser(async () => {
        const res = await call('POST', '/api/auth/oidc/password', {
          payload: { password: PASSWORD },
        })
        expect(res.statusCode).toBe(401)
        expect(lastCookie(res, 'token')).toBeUndefined()
      })
    })

    it('refuses an unlinked Google account without telling about emails', async () => {
      await withUser(async () => {
        const { flow, url } = await startSignIn()
        const res = await back(
          flow,
          `code=good-code&state=${url.searchParams.get('state')}`,
        )
        expect(res.headers.location).toBe('/auth?google=inconnu')
        expect(lastCookie(res, 'oidc_step')).toBeUndefined()
      })
    })

    it('refuses a wrong state, a replayed state and a missing flow', async () => {
      await withUser(async ({ id, tx }) => {
        await linkDirectly(tx, id)
        const { flow, url } = await startSignIn()
        const state = url.searchParams.get('state')!
        expect(
          (await back(flow, 'code=good-code&state=other')).headers.location,
        ).toBe('/auth?google=erreur')
        // The wrong try did not spend it; the right one does, once.
        expect(
          (await back(flow, `code=good-code&state=${state}`)).headers.location,
        ).toBe('/auth?etape=google')
        expect(
          (await back(flow, `code=good-code&state=${state}`)).headers.location,
        ).toBe('/auth?google=erreur')
        const none = await call(
          'GET',
          `/api/auth/oidc/google/callback?code=good-code&state=${state}`,
        )
        expect(none.headers.location).toBe('/auth?google=erreur')
      })
    })

    it('signs in with a token that names no email (scope openid)', async () => {
      await withUser(async ({ id, tx }) => {
        await linkDirectly(tx, id)
        const { flow, url } = await startSignIn()
        google.override = { email_verified: undefined }
        const res = await back(
          flow,
          `code=good-code&state=${url.searchParams.get('state')}`,
        )
        expect(res.headers.location).toBe('/auth?etape=google')
      })
    })

    it.each([
      ['another nonce', { nonce: 'not-this-one' }],
      ['another audience', { aud: 'someone-else' }],
      ['another issuer', { iss: 'https://evil.test' }],
      ['an expired token', { exp: Math.floor(Date.now() / 1000) - 3600 }],
      ['an unverified email', { email_verified: false }],
    ])('refuses %s', async (_name, override) => {
      await withUser(async ({ id, tx }) => {
        await linkDirectly(tx, id)
        const { flow, url } = await startSignIn()
        google.override = override
        const res = await back(
          flow,
          `code=good-code&state=${url.searchParams.get('state')}`,
        )
        expect(res.headers.location).toBe('/auth?google=erreur')
        expect(lastCookie(res, 'oidc_step')).toBeUndefined()
      })
    })

    it('refuses a code Google refuses, and a cancel', async () => {
      await withUser(async ({ id, tx }) => {
        await linkDirectly(tx, id)
        const a = await startSignIn()
        expect(
          (
            await back(
              a.flow,
              `code=bad&state=${a.url.searchParams.get('state')}`,
            )
          ).headers.location,
        ).toBe('/auth?google=erreur')
        const b = await startSignIn()
        expect(
          (
            await back(
              b.flow,
              `error=access_denied&state=${b.url.searchParams.get('state')}`,
            )
          ).headers.location,
        ).toBe('/auth?google=erreur')
      })
    })
  })

  describe('linking', () => {
    async function signInWithPassword(): Promise<string> {
      const res = await call('POST', '/api/auth/login', {
        payload: { email: EMAIL, password: PASSWORD },
      })
      expect(res.statusCode, res.body).toBe(200)
      return `token=${lastCookie(res, 'token')}; refresh_token=${lastCookie(res, 'refresh_token')}`
    }

    it('links under a fresh session, lists, then unlinks', async () => {
      await withUser(async () => {
        const session = await signInWithPassword()
        const start = await call('POST', '/api/auth/oidc/google/link', {
          cookie: session,
        })
        expect(start.statusCode, start.body).toBe(200)
        const url = new URL((start.json() as { url: string }).url)
        google.nonce = url.searchParams.get('nonce')!
        const res = await back(
          lastCookie(start, 'oidc_flow')!,
          `code=good-code&state=${url.searchParams.get('state')}`,
        )
        expect(res.headers.location).toBe('/settings/security?google=lie')

        const list = await call('GET', '/api/auth/oidc/identities', {
          cookie: session,
        })
        expect(list.json()).toEqual([
          expect.objectContaining({ provider: 'google', lastUsedAt: null }),
        ])

        expect(
          (await call('DELETE', '/api/auth/oidc/google', { cookie: session }))
            .statusCode,
        ).toBe(204)
        expect(
          (
            await call('GET', '/api/auth/oidc/identities', { cookie: session })
          ).json(),
        ).toEqual([])
        expect(
          (await call('DELETE', '/api/auth/oidc/google', { cookie: session }))
            .statusCode,
        ).toBe(404)
      })
    })

    it('says a Google account already linked to someone else is taken', async () => {
      await withUser(async ({ tx }) => {
        const [other] = await tx
          .insert(usersTable)
          .values({
            email: 'other@example.test',
            name: 'Other Test',
            passwordHash,
            emailVerifiedAt: new Date(),
            ...acceptedTerms(),
          })
          .returning({ id: usersTable.id })
        await linkDirectly(tx, other!.id)
        const session = await signInWithPassword()
        const start = await call('POST', '/api/auth/oidc/google/link', {
          cookie: session,
        })
        const url = new URL((start.json() as { url: string }).url)
        google.nonce = url.searchParams.get('nonce')!
        const res = await back(
          lastCookie(start, 'oidc_flow')!,
          `code=good-code&state=${url.searchParams.get('state')}`,
        )
        expect(res.headers.location).toBe('/settings/security?google=pris')
      })
    })

    it('needs a session to link or unlink', async () => {
      await withUser(async () => {
        expect(
          (await call('POST', '/api/auth/oidc/google/link')).statusCode,
        ).toBe(401)
        expect((await call('DELETE', '/api/auth/oidc/google')).statusCode).toBe(
          401,
        )
      })
    })

    it('never links the admin account', async () => {
      await withUser(async ({ id, tx }) => {
        const session = await signInWithPassword()
        const res = await call('POST', '/api/auth/oidc/google/link', {
          cookie: session,
        })
        expect(res.statusCode).toBe(403)
        // The database refuses it whatever the path.
        await expect(
          tx.transaction(async (sp) => {
            await linkDirectly(sp, id)
          }),
        ).rejects.toThrow()
      }, 'admin')
    })

    describe('from the phone app (#1520)', () => {
      const verifier = 'v'.repeat(43)
      const challenge = createHash('sha256')
        .update(verifier)
        .digest('base64url')
      const START = `/api/auth/oidc/google/start?app=${challenge}&intent=link`

      /** Google said yes in the phone's sign-in window: the address it ends on. */
      async function comeBack(query = 'code=good-code') {
        const start = await call('GET', START)
        expect(start.statusCode).toBe(302)
        const url = new URL(start.headers.location as string)
        google.nonce = url.searchParams.get('nonce')!
        const res = await back(
          lastCookie(start, 'oidc_flow')!,
          `${query}&state=${url.searchParams.get('state')}`,
        )
        expect(res.statusCode).toBe(302)
        return new URL(res.headers.location as string)
      }

      const finish = (payload: object, cookie?: string) =>
        call('POST', '/api/auth/oidc/google/link/app', { cookie, payload })

      const identities = (tx: Db) => tx.select().from(userIdentitiesTable)

      it('links with the step, the secret the app kept and its session', async () => {
        await withUser(async ({ id, tx }) => {
          const session = await signInWithPassword()
          const landing = await comeBack()
          expect(landing.href).toMatch(/^capi:\/\/google\?etape=[\w-]{43}$/)
          // Google alone writes nothing: the app's session does.
          expect(await identities(tx)).toEqual([])
          const step = landing.searchParams.get('etape')!

          const res = await finish({ step, verifier }, session)
          expect(res.statusCode, res.body).toBe(204)
          const rows = await identities(tx)
          expect(rows).toEqual([
            expect.objectContaining({ userId: id, provider: 'google' }),
          ])
          // Neither the address nor the row holds the sub.
          expect(landing.href + JSON.stringify(rows)).not.toContain(SUB)
          // A step links once.
          expect((await finish({ step, verifier }, session)).statusCode).toBe(
            400,
          )
        })
      })

      it('refuses without the session’s proof: no session, no secret, not its own', async () => {
        await withUser(async ({ tx }) => {
          const session = await signInWithPassword()
          const step = (await comeBack()).searchParams.get('etape')!
          // Whoever caught the address has no session of the account…
          expect((await finish({ step, verifier })).statusCode).toBe(401)
          // …and a session without the secret the app started with is refused.
          for (const payload of [
            { step },
            { step, verifier: 'w'.repeat(43) },
            { step: 's'.repeat(43), verifier },
          ])
            expect((await finish(payload, session)).statusCode).toBe(400)
          expect(await identities(tx)).toEqual([])
          // The right one still works after the refusals.
          expect((await finish({ step, verifier }, session)).statusCode).toBe(
            204,
          )
        })
      })

      it('refuses a session that is not fresh, and keeps the step for after', async () => {
        await withUser(async ({ id, tx }) => {
          const session = await signInWithPassword()
          const step = (await comeBack()).searchParams.get('etape')!
          // The same account, signed in six minutes ago.
          const stale = `token=${app.get(JwtService).sign({
            sub: id,
            auth_time: Math.floor(Date.now() / 1000) - 6 * 60,
          })}`
          const refused = await finish({ step, verifier }, stale)
          expect(refused.statusCode, refused.body).toBe(403)
          expect(await identities(tx)).toEqual([])
          expect((await finish({ step, verifier }, session)).statusCode).toBe(
            204,
          )
        })
      })

      it('says a Google account already linked elsewhere is taken', async () => {
        await withUser(async ({ tx }) => {
          const [other] = await tx
            .insert(usersTable)
            .values({
              email: 'other@example.test',
              name: 'Other Test',
              passwordHash,
              emailVerifiedAt: new Date(),
              ...acceptedTerms(),
            })
            .returning({ id: usersTable.id })
          await linkDirectly(tx, other!.id)
          const session = await signInWithPassword()
          const step = (await comeBack()).searchParams.get('etape')!
          const res = await finish({ step, verifier }, session)
          // The database's unique key refuses it (and ends this test's
          // transaction: nothing can be read after).
          expect(res.statusCode, res.body).toBe(409)
        })
      })

      it('comes back to the app with an error when Google has nothing', async () => {
        await withUser(async () => {
          expect((await comeBack('error=access_denied')).href).toBe(
            'capi://google?google=erreur',
          )
          expect((await comeBack('code=bad-code')).href).toBe(
            'capi://google?google=erreur',
          )
        })
      })

      it('starts only with the app’s SHA-256', async () => {
        for (const url of [
          '/api/auth/oidc/google/start?intent=link',
          '/api/auth/oidc/google/start?app=short&intent=link',
          `/api/auth/oidc/google/start?app=${challenge}&intent=other`,
        ])
          expect((await call('GET', url)).statusCode).toBe(400)
      })

      it('never links the admin account', async () => {
        await withUser(async ({ tx }) => {
          const session = await signInWithPassword()
          const step = (await comeBack()).searchParams.get('etape')!
          expect((await finish({ step, verifier }, session)).statusCode).toBe(
            403,
          )
          expect(await identities(tx)).toEqual([])
        }, 'admin')
      })
    })
  })

  describe('database', () => {
    it('keeps a hash of the sub, never the sub, and one account per Google account', async () => {
      await withUser(async ({ id, tx }) => {
        await expect(
          tx.transaction(async (sp) => {
            await sp
              .insert(userIdentitiesTable)
              .values({ userId: id, provider: 'google', subjectKey: SUB })
          }),
        ).rejects.toThrow()
        await expect(
          tx.transaction(async (sp) => {
            await sp.insert(userIdentitiesTable).values({
              userId: id,
              provider: 'facebook' as 'google',
              subjectKey: oidc.subjectKey('google', SUB),
            })
          }),
        ).rejects.toThrow()
        await linkDirectly(tx, id)
        const [other] = await tx
          .insert(usersTable)
          .values({
            email: 'other@example.test',
            name: 'Other Test',
            passwordHash,
            emailVerifiedAt: new Date(),
            ...acceptedTerms(),
          })
          .returning({ id: usersTable.id })
        await expect(
          tx.transaction(async (sp) => {
            await linkDirectly(sp, other!.id)
          }),
        ).rejects.toThrow()
      })
    })
  })
})
