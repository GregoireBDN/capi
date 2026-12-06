import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { setUserTextEncryption } from '#/common/encryption/user-text'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { cicCsv, type CicRow } from '#/imports/testing/cic-csv-fixture'
import { registerMultipart } from '#/imports/upload/multipart'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * Search, rules and dedupe once the labels are under the user's key (ADR
 * 0011 B3, #747), through the real Nest + Fastify stack and the test
 * database: the move makes the import hashes again under the key, a
 * re-import or an overlapping file still creates no duplicate, the rules
 * and the search find the same rows as before, and the database refuses an
 * unkeyed hash afterwards. Synthetic labels only; each test rolls back.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')
const EMAIL = 'search-owner@example.test'
const PASSWORD = 'correct horse battery staple'

// Two identical card payments on the same day, as banks do: both kept.
const OCTOBER: CicRow[] = [
  {
    date: '2026-10-02',
    amountCents: -390,
    label: 'PAIEMENT CB 0210 TESTVILLE BOULANGERIEZ',
    balanceCents: 99610,
  },
  {
    date: '2026-10-02',
    amountCents: -390,
    label: 'PAIEMENT CB 0210 TESTVILLE BOULANGERIEZ',
    balanceCents: 99220,
  },
  {
    date: '2026-10-03',
    amountCents: -2599,
    label: 'PRLV SEPA OPERATEURZ 100%_MOBILE',
    balanceCents: 96621,
  },
  {
    date: '2026-10-05',
    amountCents: 150000,
    label: 'VIR SEPA SALAIRE EMPLOYEURZ',
    balanceCents: 246621,
  },
]
const LATER: CicRow = {
  date: '2026-10-06',
  amountCents: -1250,
  label: 'PAIEMENT CB 0610 TESTVILLE BOULANGERIEZ',
  balanceCents: 245371,
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Search, rules and dedupe on encrypted labels (HTTP)',
  () => {
    let app: NestFastifyApplication
    let client: postgres.Sql
    let db: Db
    let currentTx: Db | undefined
    let passwordHash: string

    beforeAll(async () => {
      setUserTextEncryption(true)
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
      // A real DatabaseService on the test's transaction, so that the owner
      // scope (and its keys) runs as in the app.
      const database = Object.create(DatabaseService.prototype) as object
      Object.defineProperty(database, 'fixed', {
        get() {
          if (!currentTx) throw new Error('No test transaction is open')
          return currentTx
        },
      })
      Object.assign(database, { ping: () => Promise.resolve() })
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(DatabaseService)
        .useValue(database)
        .compile()
      app = moduleRef.createNestApplication<NestFastifyApplication>(
        createFastifyAdapter(),
        { logger: false },
      )
      await app.register(fastifyCookie)
      await registerMultipart(app)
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
      passwordHash = await bcrypt.hash(PASSWORD, 4)
    })

    afterAll(async () => {
      setUserTextEncryption(undefined)
      await app?.close()
      await client?.end()
    })

    let ipCounter = 0
    const nextIp = () => {
      ipCounter += 1
      return `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
    }

    function call(
      method: 'GET' | 'POST' | 'PATCH',
      url: string,
      { cookie, payload }: { cookie?: string; payload?: object } = {},
    ) {
      return app.inject({
        method,
        url,
        remoteAddress: nextIp(),
        headers: cookie ? { cookie } : {},
        payload,
      })
    }

    /** Previews a CIC export of `rows` on the account; returns the import. */
    async function preview(cookie: string, accountId: string, rows: CicRow[]) {
      const boundary = '----capi-test-boundary'
      const payload = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="accountId"\r\n\r\n${accountId}\r\n` +
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="export.csv"\r\nContent-Type: text/csv\r\n\r\n`,
        ),
        cicCsv(rows),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ])
      const res = await app.inject({
        method: 'POST',
        url: '/api/imports/preview',
        remoteAddress: nextIp(),
        headers: {
          cookie,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      })
      expect(res.statusCode, res.body).toBe(201)
      return res.json<{
        id: string
        counts: { new: number; duplicates: number; conflicts: number }
      }>()
    }

    async function commit(cookie: string, id: string) {
      const res = await call('POST', `/api/imports/${id}/commit`, {
        cookie,
        payload: {},
      })
      expect(res.statusCode, res.body).toBe(200)
    }

    async function bankHashes(tx: Db): Promise<string[]> {
      const rows = await tx.execute<{ hash: string }>(sql`
      select dedupe_hash as hash from transactions
       where user_id = app_user_id() and not manual order by dedupe_hash`)
      return rows.map((row) => row.hash)
    }

    async function search(cookie: string, q: string) {
      const res = await call(
        'GET',
        `/api/transactions?limit=100&q=${encodeURIComponent(q)}`,
        { cookie },
      )
      expect(res.statusCode, res.body).toBe(200)
      return res.json<{ total: number; items: { rawLabel: string }[] }>()
    }

    async function login(): Promise<Record<string, string>> {
      const res = await call('POST', '/api/auth/login', {
        payload: { email: EMAIL, password: PASSWORD },
      })
      expect(res.statusCode, res.body).toBe(200)
      return Object.fromEntries(
        res.cookies.filter((c) => c.value).map((c) => [c.name, c.value]),
      )
    }

    const cookieOf = (cookies: Record<string, string>, without?: string) =>
      Object.entries(cookies)
        .filter(([name]) => name !== without)
        .map(([name, value]) => `${name}=${value}`)
        .join('; ')

    interface Owner {
      id: string
      tx: Db
      accountId: string
    }

    async function asOwner(fn: (owner: Owner) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          currentTx = tx
          const [owner] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: EMAIL,
              name: 'Text Owner',
              passwordHash,
              role: 'user',
              emailVerifiedAt: new Date(),
            })
            .returning({ id: usersTable.id })
          await tx.execute(
            sql`select set_config('app.user_id', ${owner.id}, true)`,
          )
          const [account] = await tx
            .insert(schema.accountsTable)
            .values({ name: 'Compte test', type: 'checking' })
            .returning({ id: schema.accountsTable.id })
          await fn({ id: owner.id, tx, accountId: account.id })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    }

    it('a re-import, an overlapping file, the rules and the search work under the key', async () => {
      await asOwner(async (owner) => {
        const [category] = await owner.tx
          .insert(schema.categoriesTable)
          .values({
            slug: 'boulangerie-test',
            name: 'Boulangerie',
            kind: 'expense',
          })
          .returning({ id: schema.categoriesTable.id })

        // Imported before the move: clear labels, unkeyed hashes.
        setUserTextEncryption(false)
        const cookies = await login()
        const cookie = cookieOf(cookies)
        let imported
        try {
          imported = await preview(cookie, owner.accountId, OCTOBER)
          expect(imported.counts.new).toBe(4)
          await commit(cookie, imported.id)
        } finally {
          setUserTextEncryption(true)
        }
        const before = await bankHashes(owner.tx)
        expect(before).toHaveLength(4)
        for (const hash of before) expect(hash).toMatch(/^[0-9a-f]{64}$/)
        const cleared = await search(cookie, 'boulangeriez')
        expect(cleared.total).toBe(2)

        // The next request moves the labels and makes the hashes again.
        expect((await search(cookie, 'boulangeriez')).total).toBe(2)
        const after = await bankHashes(owner.tx)
        expect(after).toHaveLength(4)
        for (const hash of after) expect(hash).toMatch(/^k:[0-9a-f]{62}$/)
        expect(new Set(after).size).toBe(4)

        // The same file again: every row, the two identical ones included,
        // is a duplicate; an overlapping one adds its new row only.
        const again = await preview(cookie, owner.accountId, OCTOBER)
        expect(again.counts).toMatchObject({
          new: 0,
          duplicates: 4,
          conflicts: 0,
        })
        const overlap = await preview(cookie, owner.accountId, [
          ...OCTOBER.slice(1),
          LATER,
        ])
        expect(overlap.counts).toMatchObject({ new: 1, duplicates: 3 })
        await commit(cookie, overlap.id)
        expect(await bankHashes(owner.tx)).toHaveLength(5)
        const twice = await preview(cookie, owner.accountId, [
          ...OCTOBER,
          LATER,
        ])
        expect(twice.counts).toMatchObject({ new: 0, duplicates: 5 })

        // The rules read the labels in the API.
        const rule = await call('POST', '/api/categorization-rules', {
          cookie,
          payload: { labelPattern: 'boulangeriez', categoryId: category.id },
        })
        expect(rule.statusCode, rule.body).toBe(201)
        const applied = await call('POST', '/api/categorization-rules/apply', {
          cookie,
        })
        expect(applied.statusCode, applied.body).toBe(200)
        const filed = await call(
          'GET',
          `/api/transactions?categoryId=${category.id}`,
          { cookie },
        )
        expect(filed.json<{ total: number }>().total).toBe(3)

        // The search: case ignored, `%` and `_` are plain characters, other
        // filters still apply, and the totals follow.
        expect((await search(cookie, 'BoulangerieZ')).total).toBe(3)
        expect((await search(cookie, '100%_mobile')).items).toEqual([
          expect.objectContaining({
            rawLabel: 'PRLV SEPA OPERATEURZ 100%_MOBILE',
          }),
        ])
        expect((await search(cookie, '%')).total).toBe(1)
        expect((await search(cookie, 'introuvablez')).total).toBe(0)
        const narrowed = await call(
          'GET',
          '/api/transactions?q=boulangeriez&from=2026-10-06',
          { cookie },
        )
        expect(narrowed.json<{ total: number }>().total).toBe(1)
        const summary = await call(
          'GET',
          '/api/transactions/summary?q=boulangeriez',
          { cookie },
        )
        expect(summary.json()).toMatchObject({ count: 3, expenseCents: -2030 })

        // A dump shows no label and no hash a guess could be tested against.
        const dump = await owner.tx.execute<{ row: string }>(
          sql`select row_to_json(t)::text as row from transactions t`,
        )
        const text = dump.map((r) => r.row).join('\n')
        expect(text).not.toContain('BOULANGERIEZ')
        for (const hash of before) expect(text).not.toContain(hash)
      })
    })

    it('a session without the key cannot search the moved labels', async () => {
      await asOwner(async () => {
        const cookies = await login()
        await search(cookieOf(cookies), 'x')
        const locked = await call('GET', '/api/transactions?q=x', {
          cookie: cookieOf(cookies, 'data_key'),
        })
        expect(locked.statusCode).toBe(423)
      })
    })

    it("refuses an unkeyed or malformed hash on a moved user's bank row", async () => {
      await asOwner(async (owner) => {
        const cookies = await login()
        const cookie = cookieOf(cookies)
        await search(cookie, 'x')
        const imported = await preview(cookie, owner.accountId, OCTOBER)
        await commit(cookie, imported.id)
        const [row] = await owner.tx.execute<{ id: string }>(
          sql`select id from transactions where not manual limit 1`,
        )
        const refused = (error: unknown) =>
          String((error as { cause?: unknown }).cause ?? error)
        await expect(
          owner.tx.transaction((sp) =>
            sp.execute(
              sql`update transactions set dedupe_hash = ${'a'.repeat(64)} where id = ${row.id}`,
            ),
          ),
        ).rejects.toSatisfy((error) =>
          /dedupe_hash must be keyed/.test(refused(error)),
        )
        await expect(
          owner.tx.transaction((sp) =>
            sp.execute(
              sql`update transactions set dedupe_hash = ${'k:zz'} where id = ${row.id}`,
            ),
          ),
        ).rejects.toSatisfy((error) =>
          /transactions_keyed_hash_form/.test(refused(error)),
        )
      })
    })

    it('a preview made before the move is refused at commit, not written unkeyed', async () => {
      await asOwner(async (owner) => {
        setUserTextEncryption(false)
        const cookies = await login()
        const cookie = cookieOf(cookies)
        let pending
        try {
          pending = await preview(cookie, owner.accountId, OCTOBER)
        } finally {
          setUserTextEncryption(true)
        }
        const res = await call('POST', `/api/imports/${pending.id}/commit`, {
          cookie,
          payload: {},
        })
        expect(res.statusCode).toBe(409)
        expect(await bankHashes(owner.tx)).toHaveLength(0)
      })
    })
  },
)
