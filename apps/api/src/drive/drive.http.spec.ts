import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AppModule } from '#/app.module'
import { DRIVE_FILE_SCOPE } from '#/auth/oidc/drive-grants'
import {
  DRIVE_PICKER_CONFIG,
  OIDC_FETCH,
  OIDC_PROVIDERS_CONFIG,
  type OidcProviderConfig,
} from '#/auth/oidc/providers'
import { SignInFailures } from '#/auth/proof-of-work/sign-in-failures'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import {
  DRIVE_FETCH,
  DRIVE_FILE_MAX_BYTES,
  DRIVE_FILES_URL,
} from './drive.service'

/**
 * A file from Google Drive (#898) through the real Nest + Fastify stack on
 * the test database, Google and Drive played by fakes: `drive.file` asked
 * apart from the sign-in, the access kept in memory for the account that
 * asked, a picked file handed back with its type read from its bytes,
 * never a way out of the app. Synthetic users and files; each test rolls back.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const EMAIL = 'owner@example.test'
const PASSWORD = 'synthetic-password-1'
const FILE_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-0123'
const CSV =
  'date;amount;label;balance\n2026-01-02;-12,30;SYNTHETIC SHOP;100,00\n'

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

/** What the fake Google token endpoint answers, and what Drive serves. */
const google = {
  token: {} as Record<string, unknown>,
  files: new Map<string, { name: string; content: Buffer; size?: string }>(),
  status: undefined as number | undefined,
  calls: [] as { url: string; authorization?: string }[],
  revoked: [] as string[],
}

const oidcFetch = (async (
  input: string | URL | Request,
  init?: RequestInit,
) => {
  const url = String(input)
  if (url === PROVIDER.tokenEndpoint) {
    const form = new URLSearchParams(String(init?.body))
    if (form.get('code') !== 'good-code')
      return Response.json({ error: 'invalid_grant' }, { status: 400 })
    return Response.json(google.token)
  }
  throw new Error(`unexpected fetch ${url}`)
}) as typeof fetch

const driveFetch = (async (
  input: string | URL | Request,
  init?: RequestInit,
) => {
  const url = new URL(String(input))
  if (url.origin + url.pathname === 'https://oauth2.googleapis.com/revoke') {
    google.revoked.push(new URLSearchParams(String(init?.body)).get('token')!)
    return new Response(null, { status: 200 })
  }
  const authorization =
    new Headers(init?.headers).get('authorization') ?? undefined
  google.calls.push({ url: String(input), authorization })
  if (google.status) return new Response(null, { status: google.status })
  const id = decodeURIComponent(
    url.pathname.slice(new URL(DRIVE_FILES_URL).pathname.length + 1),
  )
  const file = google.files.get(id)
  if (!file || authorization !== 'Bearer drive-token')
    return Response.json({ error: { code: 404 } }, { status: 404 })
  if (url.searchParams.get('alt') === 'media') return new Response(file.content)
  return Response.json({
    name: file.name,
    size: file.size ?? String(file.content.length),
  })
}) as typeof fetch

describe.skipIf(!process.env.DATABASE_URL)(
  'A file from Google Drive (HTTP)',
  () => {
    let app: NestFastifyApplication
    let client: postgres.Sql
    let db: Db
    let currentTx: Db | undefined
    let passwordHash: string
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
        .useValue(oidcFetch)
        .overrideProvider(DRIVE_PICKER_CONFIG)
        .useValue({ apiKey: 'picker-key', appId: '123456789' })
        .overrideProvider(DRIVE_FETCH)
        .useValue(driveFetch)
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
    })

    afterAll(async () => {
      env.secondFactorRequired = wasRequired
      await app?.close()
      await client?.end()
    })

    beforeEach(() => {
      google.token = {
        access_token: 'drive-token',
        expires_in: 3599,
        scope: `${DRIVE_FILE_SCOPE} openid`,
        token_type: 'Bearer',
      }
      google.files = new Map([
        [FILE_ID, { name: 'Relevé janvier.csv', content: Buffer.from(CSV) }],
      ])
      google.status = undefined
      google.calls = []
      google.revoked = []
    })

    let ipCounter = 0
    const nextIp = () => {
      ipCounter += 1
      return `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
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

    async function withSession(
      fn: (session: string) => Promise<void>,
      role: 'user' | 'admin' = 'user',
    ) {
      await db
        .transaction(async (tx) => {
          currentTx = tx
          await tx.insert(usersTable).values({
            email: EMAIL,
            name: 'Owner Test',
            passwordHash,
            emailVerifiedAt: new Date(),
            role,
            ...acceptedTerms(),
          })
          const res = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL, password: PASSWORD },
          })
          expect(res.statusCode, res.body).toBe(200)
          const session = `token=${lastCookie(res, 'token')}; refresh_token=${lastCookie(res, 'refresh_token')}`
          try {
            await fn(session)
          } finally {
            // The access lives in memory: never left to the next test.
            await call('DELETE', '/api/drive/picker', { cookie: session })
          }
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    }

    /** Asks Google for Drive, then comes back with `query`. */
    async function consent(session: string, back = '/import', query?: string) {
      const start = await call('POST', '/api/auth/oidc/google/drive', {
        cookie: session,
        payload: { back },
      })
      expect(start.statusCode, start.body).toBe(200)
      const url = new URL((start.json() as { url: string }).url)
      const res = await call(
        'GET',
        `/api/auth/oidc/google/callback?${query ?? `code=good-code&state=${url.searchParams.get('state')}`}`,
        { cookie: `oidc_flow=${lastCookie(start, 'oidc_flow')}` },
      )
      expect(res.statusCode).toBe(302)
      return { url, location: res.headers.location as string }
    }

    it('asks Google for drive.file only, apart from the sign-in, with no refresh token', async () => {
      await withSession(async (session) => {
        const { url } = await consent(session)
        expect(url.searchParams.get('scope')).toBe(DRIVE_FILE_SCOPE)
        expect(url.searchParams.get('access_type')).toBe('online')
        expect(url.searchParams.get('include_granted_scopes')).toBe('true')
        expect(url.searchParams.get('code_challenge_method')).toBe('S256')
        expect(url.searchParams.has('nonce')).toBe(false)
      })
    })

    it('hands the Picker its access, then the picked file, like one from the phone', async () => {
      await withSession(async (session) => {
        const before = await call('GET', '/api/drive/picker', {
          cookie: session,
        })
        expect(before.json()).toEqual({
          available: true,
          accessToken: null,
          expiresAt: null,
          apiKey: 'picker-key',
          appId: '123456789',
        })

        const { location } = await consent(session, '/import?compte=1')
        expect(location).toBe('/import?compte=1&drive=ouvert')

        const picker = (
          await call('GET', '/api/drive/picker', { cookie: session })
        ).json()
        expect(picker).toMatchObject({
          available: true,
          accessToken: 'drive-token',
        })
        expect(new Date(picker.expiresAt).getTime()).toBeGreaterThan(
          Date.now() + 50 * 60_000,
        )

        const file = await call('GET', `/api/drive/files/${FILE_ID}`, {
          cookie: session,
        })
        expect(file.statusCode, file.body).toBe(200)
        expect(file.headers['content-type']).toMatch(/^text\/csv/)
        expect(file.headers['cache-control']).toBe('no-store')
        expect(decodeURIComponent(file.headers['x-file-name'] as string)).toBe(
          'Relevé janvier.csv',
        )
        expect(file.body).toBe(CSV)
        expect(
          google.calls.every((c) => c.authorization === 'Bearer drive-token'),
        ).toBe(true)
      })
    })

    it('reads a PDF as a PDF whatever its name, and refuses what is neither', async () => {
      await withSession(async (session) => {
        await consent(session)
        google.files.set(FILE_ID, {
          name: 'notes.csv',
          content: Buffer.from('%PDF-1.7\n%synthetic\n'),
        })
        const pdf = await call('GET', `/api/drive/files/${FILE_ID}`, {
          cookie: session,
        })
        expect(pdf.headers['content-type']).toBe('application/pdf')

        google.files.set(FILE_ID, {
          name: 'a.csv',
          content: Buffer.from([
            0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 0, 0, 0, 0,
          ]),
        })
        expect(
          (
            await call('GET', `/api/drive/files/${FILE_ID}`, {
              cookie: session,
            })
          ).statusCode,
        ).toBe(415)
      })
    })

    it('refuses a file over the limit, by its size or by its bytes', async () => {
      await withSession(async (session) => {
        await consent(session)
        google.files.set(FILE_ID, {
          name: 'big.csv',
          content: Buffer.from(CSV),
          size: String(DRIVE_FILE_MAX_BYTES + 1),
        })
        expect(
          (
            await call('GET', `/api/drive/files/${FILE_ID}`, {
              cookie: session,
            })
          ).statusCode,
        ).toBe(413)
        google.files.set(FILE_ID, {
          name: 'big.csv',
          content: Buffer.alloc(DRIVE_FILE_MAX_BYTES + 1, 0x41),
          size: '10',
        })
        expect(
          (
            await call('GET', `/api/drive/files/${FILE_ID}`, {
              cookie: session,
            })
          ).statusCode,
        ).toBe(413)
      })
    })

    it('reads nothing without Google’s yes, nor a file Drive keeps from Capi', async () => {
      await withSession(async (session) => {
        expect(
          (
            await call('GET', `/api/drive/files/${FILE_ID}`, {
              cookie: session,
            })
          ).statusCode,
        ).toBe(404)
        expect(google.calls).toEqual([])
        await consent(session)
        expect(
          (
            await call('GET', '/api/drive/files/1NotPickedThroughCapi000', {
              cookie: session,
            })
          ).statusCode,
        ).toBe(404)
        expect(
          (
            await call('GET', '/api/drive/files/bad%2Fid..', {
              cookie: session,
            })
          ).statusCode,
        ).toBe(404)
        google.status = 401
        expect(
          (
            await call('GET', `/api/drive/files/${FILE_ID}`, {
              cookie: session,
            })
          ).statusCode,
        ).toBe(404)
        // Google said the access ended: forgotten, the Picker asks again.
        expect(
          (await call('GET', '/api/drive/picker', { cookie: session })).json(),
        ).toMatchObject({ accessToken: null })
      })
    })

    it('keeps nothing when Google gives less than drive.file, or the person says no', async () => {
      await withSession(async (session) => {
        google.token = {
          access_token: 'drive-token',
          expires_in: 3599,
          scope: 'openid',
        }
        expect((await consent(session)).location).toBe('/import?drive=erreur')
        // A wrong state comes back to the page too, with nothing kept.
        expect(
          (await consent(session, '/crypto', 'error=access_denied&state=x'))
            .location,
        ).toBe('/crypto?drive=erreur')
        const start = await call('POST', '/api/auth/oidc/google/drive', {
          cookie: session,
          payload: { back: '/documents' },
        })
        const state = new URL(
          (start.json() as { url: string }).url,
        ).searchParams.get('state')
        const res = await call(
          'GET',
          `/api/auth/oidc/google/callback?error=access_denied&state=${state}`,
          {
            cookie: `oidc_flow=${lastCookie(start, 'oidc_flow')}`,
          },
        )
        expect(res.headers.location).toBe('/documents?drive=erreur')
        expect(
          (await call('GET', '/api/drive/picker', { cookie: session })).json(),
        ).toMatchObject({ accessToken: null })
      })
    })

    it('never sends the browser out of the app', async () => {
      await withSession(async (session) => {
        for (const back of [
          '//evil.test/x',
          'https://evil.test',
          '/\\evil.test',
          'import',
          '/a b',
        ])
          expect(
            (
              await call('POST', '/api/auth/oidc/google/drive', {
                cookie: session,
                payload: { back },
              })
            ).statusCode,
            back,
          ).toBe(400)
        expect((await consent(session, '/.//evil.test/x')).location).toBe(
          '/?drive=ouvert',
        )
      })
    })

    it('forgets the access on demand, and Google drops the token', async () => {
      await withSession(async (session) => {
        await consent(session)
        expect(
          (await call('DELETE', '/api/drive/picker', { cookie: session }))
            .statusCode,
        ).toBe(204)
        expect(google.revoked).toEqual(['drive-token'])
        expect(
          (await call('GET', '/api/drive/picker', { cookie: session })).json(),
        ).toMatchObject({ accessToken: null })
      })
    })

    it('needs a session, and never opens Drive to the admin account', async () => {
      expect((await call('GET', '/api/drive/picker')).statusCode).toBe(401)
      expect(
        (await call('GET', `/api/drive/files/${FILE_ID}`)).statusCode,
      ).toBe(401)
      expect(
        (
          await call('POST', '/api/auth/oidc/google/drive', {
            payload: { back: '/import' },
          })
        ).statusCode,
      ).toBe(401)
      await withSession(async (session) => {
        expect(
          (
            await call('POST', '/api/auth/oidc/google/drive', {
              cookie: session,
              payload: { back: '/import' },
            })
          ).statusCode,
        ).toBe(403)
      }, 'admin')
    })
  },
)
