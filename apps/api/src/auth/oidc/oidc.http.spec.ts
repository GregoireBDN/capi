import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from 'node:crypto'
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
  APPLE_ISSUER,
  AppleClientSecret,
  OIDC_FETCH,
  OIDC_PROVIDERS_CONFIG,
  appleProvider,
  type OidcProviderConfig,
} from './providers'

/**
 * Sign in with Google (#896, ADR 0012) and Apple (#897) through the real
 * Nest + Fastify stack on the test database, each played by a fake token
 * endpoint and key set: PKCE, `state` and `nonce` checked and used once, an unlinked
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
  clientSecret: () => 'secret.test',
  authorizationEndpoint: 'https://idp.test/auth',
  tokenEndpoint: 'https://idp.test/token',
  jwksUri: 'https://idp.test/certs',
  issuers: ['https://accounts.google.com'],
  scope: 'openid',
  pkce: true,
  authorizationParams: { prompt: 'select_account' },
}

/** Apple (#897): its real settings, its endpoints on a fake host. */
const APPLE_TEAM = 'TEAM000001'
const APPLE_KEY = 'KEY0000001'
const appleKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const APPLE: OidcProviderConfig = {
  ...appleProvider(
    new AppleClientSecret({
      clientId: 'cloud.capi.test',
      teamId: APPLE_TEAM,
      keyId: APPLE_KEY,
      key: appleKeys.privateKey,
    }),
    'cloud.capi.test',
  ),
  authorizationEndpoint: 'https://apple.test/auth/authorize',
  tokenEndpoint: 'https://apple.test/auth/token',
  jwksUri: 'https://apple.test/auth/keys',
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const KID = 'test-key'

function idToken(
  claims: Record<string, unknown>,
  key: Parameters<typeof sign>[2] = privateKey,
): string {
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' }),
  ).toString('base64url')
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const signature = sign(
    'RSA-SHA256',
    Buffer.from(`${header}.${payload}`),
    key,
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

/** What the fake Apple answers, and what it was sent. */
const apple = {
  claims: (nonce: string): Record<string, unknown> => ({
    iss: APPLE_ISSUER,
    aud: APPLE.clientId,
    sub: '000123.0a1b2c3d4e5f.0456',
    nonce,
    nonce_supported: true,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
  }),
  override: {} as Record<string, unknown>,
  /** Signs the ID token with another key (a forged token). */
  forge: false,
  nonce: undefined as string | undefined,
  form: undefined as URLSearchParams | undefined,
}

/** Checks Apple's client secret the way Apple does: ES256 by the team's key. */
function appleSecretValid(secret: string | null): boolean {
  const [header, payload, signature] = (secret ?? '').split('.')
  if (!header || !payload || !signature) return false
  const ok = verify(
    'sha256',
    Buffer.from(`${header}.${payload}`),
    { key: createPublicKey(appleKeys.privateKey), dsaEncoding: 'ieee-p1363' },
    Buffer.from(signature, 'base64url'),
  )
  const head = JSON.parse(Buffer.from(header, 'base64url').toString())
  const body = JSON.parse(Buffer.from(payload, 'base64url').toString())
  return (
    ok &&
    head.alg === 'ES256' &&
    head.kid === APPLE_KEY &&
    body.iss === APPLE_TEAM &&
    body.sub === APPLE.clientId &&
    body.aud === APPLE_ISSUER &&
    body.exp > Date.now() / 1000
  )
}

const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey

const fakeFetch = (async (
  input: string | URL | Request,
  init?: RequestInit,
) => {
  const url = String(input)
  if (url === APPLE.tokenEndpoint) {
    const form = new URLSearchParams(String(init?.body))
    apple.form = form
    if (
      form.get('code') !== 'good-code' ||
      !appleSecretValid(form.get('client_secret'))
    )
      return Response.json({ error: 'invalid_client' }, { status: 400 })
    return Response.json({
      id_token: idToken(
        { ...apple.claims(apple.nonce!), ...apple.override },
        apple.forge ? otherKey : privateKey,
      ),
    })
  }
  if (url === PROVIDER.jwksUri || url === APPLE.jwksUri) {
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

describe.skipIf(!process.env.DATABASE_URL)(
  'Sign in with an outside account (HTTP)',
  () => {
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
        .useValue({ google: PROVIDER, apple: APPLE })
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
      apple.override = {}
      apple.forge = false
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

    const linkDirectly = (
      tx: Db,
      userId: string,
      sub = SUB,
      provider: 'google' | 'apple' = 'google',
    ) =>
      tx.insert(userIdentitiesTable).values({
        userId,
        provider,
        subjectKey: oidc.subjectKey(provider, sub),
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
            createHash('sha256')
              .update(google.lastVerifier!)
              .digest('base64url'),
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
            (await back(flow, `code=good-code&state=${state}`)).headers
              .location,
          ).toBe('/auth?etape=google')
          expect(
            (await back(flow, `code=good-code&state=${state}`)).headers
              .location,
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
              await call('GET', '/api/auth/oidc/identities', {
                cookie: session,
              })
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
          expect(
            (await call('DELETE', '/api/auth/oidc/google')).statusCode,
          ).toBe(401)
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
    })

    describe('Apple (#897)', () => {
      const APPLE_SUB = '000123.0a1b2c3d4e5f.0456'

      async function startApple() {
        const res = await call('GET', '/api/auth/oidc/apple/start')
        expect(res.statusCode).toBe(302)
        const url = new URL(res.headers.location as string)
        apple.nonce = url.searchParams.get('nonce')!
        return { flow: lastCookie(res, 'oidc_flow')!, url }
      }

      const backFromApple = (flow: string, query: string) =>
        call('GET', `/api/auth/oidc/apple/callback?${query}`, {
          cookie: `oidc_flow=${flow}`,
        })

      it('asks Apple for no scope, answered by a plain redirect', async () => {
        await withUser(async () => {
          const { url } = await startApple()
          expect(url.origin + url.pathname).toBe(APPLE.authorizationEndpoint)
          expect(url.searchParams.get('client_id')).toBe(APPLE.clientId)
          expect(url.searchParams.has('scope')).toBe(false)
          expect(url.searchParams.get('response_mode')).toBe('query')
          expect(url.searchParams.get('response_type')).toBe('code')
          expect(url.searchParams.get('nonce')).toMatch(/^[\w-]{43}$/)
          expect(url.searchParams.has('code_challenge')).toBe(false)
          expect(url.searchParams.has('prompt')).toBe(false)
          expect(url.searchParams.get('redirect_uri')).toBe(
            `${new URL(env.APP_URL).origin}/api/auth/oidc/apple/callback`,
          )
        })
      })

      it.each([
        ['a hidden email', {}],
        [
          'a private relay address',
          {
            email: 'abc123@privaterelay.appleid.com',
            email_verified: 'true',
            is_private_email: 'true',
          },
        ],
      ])(
        'signs in a linked account with %s once the password opens it',
        async (_name, override) => {
          await withUser(async ({ id, tx }) => {
            await linkDirectly(tx, id, APPLE_SUB, 'apple')
            const { flow, url } = await startApple()
            apple.override = override
            const res = await backFromApple(
              flow,
              `code=good-code&state=${url.searchParams.get('state')}`,
            )
            expect(res.headers.location).toBe('/auth?etape=apple')
            // A client secret signed by the team's key, and no PKCE verifier.
            expect(apple.form?.get('client_id')).toBe(APPLE.clientId)
            expect(apple.form?.has('code_verifier')).toBe(false)
            expect(lastCookie(res, 'token')).toBeUndefined()
            const open = await call('POST', '/api/auth/oidc/password', {
              cookie: `oidc_step=${lastCookie(res, 'oidc_step')}`,
              payload: { password: PASSWORD },
            })
            expect(open.statusCode, open.body).toBe(200)
            const [session] = await tx
              .select({ method: refreshTokensTable.signInMethod })
              .from(refreshTokensTable)
              .where(eq(refreshTokensTable.userId, id))
            expect(session?.method).toBe('apple')
            const [identity] = await tx.select().from(userIdentitiesTable)
            expect(JSON.stringify(identity)).not.toContain(APPLE_SUB)
          })
        },
      )

      it('does not take a Google link for an Apple one', async () => {
        await withUser(async ({ id, tx }) => {
          await linkDirectly(tx, id, APPLE_SUB, 'google')
          const { flow, url } = await startApple()
          const res = await backFromApple(
            flow,
            `code=good-code&state=${url.searchParams.get('state')}`,
          )
          expect(res.headers.location).toBe('/auth?apple=inconnu')
        })
      })

      it.each([
        ['a bad signature', () => (apple.forge = true)],
        ['another audience', () => (apple.override = { aud: 'someone-else' })],
        [
          'another issuer',
          () => (apple.override = { iss: 'https://accounts.google.com' }),
        ],
        ['another nonce', () => (apple.override = { nonce: 'not-this-one' })],
      ])('refuses %s', async (_name, arrange) => {
        await withUser(async ({ id, tx }) => {
          await linkDirectly(tx, id, APPLE_SUB, 'apple')
          const { flow, url } = await startApple()
          arrange()
          const res = await backFromApple(
            flow,
            `code=good-code&state=${url.searchParams.get('state')}`,
          )
          expect(res.headers.location).toBe('/auth?apple=erreur')
          expect(lastCookie(res, 'oidc_step')).toBeUndefined()
        })
      })

      it('refuses a replayed state, a Google flow and a cancel', async () => {
        await withUser(async ({ id, tx }) => {
          await linkDirectly(tx, id, APPLE_SUB, 'apple')
          const { flow, url } = await startApple()
          const state = url.searchParams.get('state')!
          expect(
            (await backFromApple(flow, `code=good-code&state=${state}`)).headers
              .location,
          ).toBe('/auth?etape=apple')
          expect(
            (await backFromApple(flow, `code=good-code&state=${state}`)).headers
              .location,
          ).toBe('/auth?apple=erreur')
          // A flow started for Google does not come back through Apple.
          const g = await startSignIn()
          expect(
            (
              await backFromApple(
                g.flow,
                `code=good-code&state=${g.url.searchParams.get('state')}`,
              )
            ).headers.location,
          ).toBe('/auth?apple=erreur')
          const c = await startApple()
          expect(
            (
              await backFromApple(
                c.flow,
                `error=user_cancelled_authorize&state=${c.url.searchParams.get('state')}`,
              )
            ).headers.location,
          ).toBe('/auth?apple=erreur')
        })
      })

      it('links beside Google, lists both, unlinks Apple only', async () => {
        await withUser(async ({ id, tx }) => {
          await linkDirectly(tx, id)
          const login = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL, password: PASSWORD },
          })
          const session = `token=${lastCookie(login, 'token')}; refresh_token=${lastCookie(login, 'refresh_token')}`
          const start = await call('POST', '/api/auth/oidc/apple/link', {
            cookie: session,
          })
          expect(start.statusCode, start.body).toBe(200)
          const url = new URL((start.json() as { url: string }).url)
          apple.nonce = url.searchParams.get('nonce')!
          const res = await backFromApple(
            lastCookie(start, 'oidc_flow')!,
            `code=good-code&state=${url.searchParams.get('state')}`,
          )
          expect(res.headers.location).toBe('/settings/security?apple=lie')
          const list = (
            await call('GET', '/api/auth/oidc/identities', { cookie: session })
          ).json() as { provider: string }[]
          expect(list.map((row) => row.provider).sort()).toEqual([
            'apple',
            'google',
          ])
          expect(
            (await call('DELETE', '/api/auth/oidc/apple', { cookie: session }))
              .statusCode,
          ).toBe(204)
          expect(
            (
              (
                await call('GET', '/api/auth/oidc/identities', {
                  cookie: session,
                })
              ).json() as {
                provider: string
              }[]
            ).map((row) => row.provider),
          ).toEqual(['google'])
        })
      })

      it('says which providers are on', async () => {
        const res = await call('GET', '/api/auth/oidc/providers')
        expect(res.json()).toEqual({ providers: ['google', 'apple'] })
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
  },
)
