import fastifyCookie from '@fastify/cookie'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import {
  LOCKED_TEXT,
  setUserTextEncryption,
} from '#/common/encryption/user-text'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { USER_TEXT_COLUMNS } from '#/database/schema/encrypted'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { walletKeyHash } from '#/crypto/wallet-keys/wallet-keys.repository'
import { payslipEmployerHash } from '#/payslips/payslips.service'
import { bankRows } from '#/transactions/testing/bank-rows'

/**
 * Labels, notes and names under each user's own key (ADR 0011 B2, #746),
 * through the real Nest + Fastify stack and the test database: the first
 * request that holds the key moves the user's rows, the screens read the
 * same text, a dump reads none of it, the database refuses clear text
 * afterwards, and a session without the key reads « Verrouillé » and cannot
 * write. Each test runs in a rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')
const EMAIL = 'text-owner@example.test'
const PASSWORD = 'correct horse battery staple'

// Synthetic words, each searched for in the raw rows afterwards.
const LABEL = 'PAIEMENT CB 0312 TESTVILLE BOULANGERIEZ'
const MERCHANT = 'Boulangeriez'
const NOTE = 'baguettesecretes'
const CONTACT = 'Camillez Testeur'
const WORDS = 'VIR CAMILLEZ'
const ENVELOPE = 'Vacanceszz'
const SECRETS = [
  'BOULANGERIEZ',
  'Boulangeriez',
  'baguettesecretes',
  'Camillez',
  'CAMILLEZ',
  'Vacanceszz',
]

describe.skipIf(!process.env.DATABASE_URL)('User text key (HTTP)', () => {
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
        // Contacts and envelopes are modules (#980): every one on.
        await switchEveryModuleOn(tx)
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

  /** Rows written before the user had a key: clear labels, server-key notes. */
  async function seedBefore({ tx, accountId }: Owner) {
    await tx.insert(schema.transactionsTable).values({
      accountId,
      bookingDate: '2026-11-03',
      amountCents: -420,
      rawLabel: LABEL,
      merchant: MERCHANT,
      note: NOTE,
      kind: 'expense',
      manual: true,
      dedupeHash: `manual:${randomUUID()}`,
    })
    await tx
      .insert(schema.contactsTable)
      .values({ name: CONTACT, matchLabels: [WORDS] })
    await tx.insert(schema.envelopesTable).values({ name: ENVELOPE })
  }

  /** Every user text column of the owner, as a dump would read it. */
  async function rawValues(tx: Db): Promise<string[]> {
    const values: string[] = []
    for (const entry of USER_TEXT_COLUMNS) {
      const column = entry.jsonb
        ? sql`${sql.identifier(entry.column)} #>> '{}'`
        : sql.identifier(entry.column)
      const rows = await tx.execute<{ value: string | null }>(sql`
        select ${column} as value
          from ${sql.identifier(entry.table)}
         where user_id = app_user_id()`)
      for (const row of rows) if (row.value !== null) values.push(row.value)
    }
    return values
  }

  async function dump(tx: Db): Promise<string> {
    const rows = await tx.execute<{ row: string }>(sql`
      select row_to_json(t)::text as row from transactions t
      union all select row_to_json(c)::text from contacts c
      union all select row_to_json(e)::text from envelopes e`)
    return rows.map((r) => r.row).join('\n')
  }

  async function movedAt(tx: Db, userId: string) {
    const [row] = await tx
      .select({ at: userKeysTable.textEncryptedAt })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))
    return row?.at ?? null
  }

  it('moves the rows at the first request with the key; the screens read the same text', async () => {
    await asOwner(async (owner) => {
      await seedBefore(owner)
      const before = await dump(owner.tx)
      expect(before).toContain('BOULANGERIEZ')

      const cookies = await login()
      const list = await call('GET', '/api/transactions', {
        cookie: cookieOf(cookies),
      })
      expect(list.statusCode, list.body).toBe(200)
      const [item] = list.json<{
        items: { rawLabel: string; merchant: string; note: string | null }[]
      }>().items
      expect(item).toMatchObject({
        rawLabel: LABEL,
        merchant: MERCHANT,
        note: NOTE,
      })

      expect(await movedAt(owner.tx, owner.id)).not.toBeNull()
      const values = await rawValues(owner.tx)
      expect(values.length).toBeGreaterThanOrEqual(6)
      for (const value of values) expect(value).toMatch(/^ut:v1:/)
      const after = await dump(owner.tx)
      for (const secret of SECRETS) expect(after).not.toContain(secret)

      const contacts = await call('GET', '/api/contacts', {
        cookie: cookieOf(cookies),
      })
      expect(contacts.json()).toEqual([
        expect.objectContaining({ name: CONTACT, matchLabels: [WORDS] }),
      ])
      const envelopes = await call('GET', '/api/envelopes', {
        cookie: cookieOf(cookies),
      })
      expect(envelopes.body).toContain(ENVELOPE)
    })
  })

  /**
   * The other copies of labels and names (#839): a subscription, a rule, a
   * closed month's report, an import's preview, an absorbed manual entry, a
   * wallet key's label and a payslip's employer.
   */
  async function seedCopies({ tx, accountId }: Owner) {
    const [category] = await tx
      .insert(schema.categoriesTable)
      .values({ name: 'Courses test', slug: 'courses-test', kind: 'expense' })
      .returning({ id: schema.categoriesTable.id })
    await tx.insert(schema.recurringItemsTable).values({
      accountId,
      merchantKey: 'BOULANGERIEZ',
      direction: 'debit',
      name: MERCHANT,
      status: 'confirmed',
      isFixedCost: true,
      cadence: 'monthly',
      amountType: 'fixed',
      typicalAmountCents: 420,
      confidence: 1,
      lastSeenDate: '2026-11-03',
    })
    await tx.insert(schema.categorizationRulesTable).values({
      position: 1,
      labelPattern: 'BOULANGERIEZ',
      categoryId: category.id,
      merchant: MERCHANT,
    })
    await tx.insert(schema.monthClosesTable).values({
      month: '2026-10',
      closedAt: new Date('2026-11-02T08:00:00Z'),
      report: { oneOffs: [{ label: LABEL }] } as never,
      reportVersion: 1,
    })
    await tx.insert(schema.importsTable).values({
      accountId,
      source: 'cic_csv',
      fileName: 'releve.csv',
      fileHash: 'f'.repeat(64),
      preview: { rows: [{ rawLabel: LABEL }] } as never,
    })
    await tx.insert(schema.transactionsTable).values(
      await bankRows(tx, {
        accountId,
        bookingDate: '2026-11-04',
        amountCents: -350,
        rawLabel: 'CB AUTRE MAGASIN',
        kind: 'expense',
        dedupeHash: 'absorbed-spec',
        absorbedManual: {
          bookingDate: '2026-11-04',
          rawLabel: LABEL,
          note: null,
        },
      }),
    )
    const [wallet] = await tx
      .insert(schema.accountsTable)
      .values({ name: 'Wallet test', type: 'crypto', cryptoSource: 'wallet' })
      .returning({ id: schema.accountsTable.id })
    const address = '0x000000000000000000000000000000000000dEaD'
    await tx.insert(schema.cryptoWalletKeysTable).values({
      accountId: wallet.id,
      family: 'evm',
      publicKey: address,
      publicKeyHash: walletKeyHash(address),
      chains: ['ethereum'],
      label: ENVELOPE,
    })
    await tx.insert(schema.payslipsTable).values({
      payMonth: '2026-11',
      employer: CONTACT,
      employerHash: payslipEmployerHash(CONTACT),
      grossCents: 300_000,
      netBeforeTaxCents: 235_000,
      incomeTaxCents: 15_000,
      netPaidCents: 220_000,
      netTaxableCents: 245_000,
      paidOn: '2026-11-28',
    })
    await tx
      .insert(schema.assistantWordsTable)
      .values({ word: WORDS, shop: MERCHANT })
    return { walletId: wallet.id }
  }

  async function dumpCopies(tx: Db): Promise<string> {
    const rows = await tx.execute<{ row: string }>(sql`
      select row_to_json(r)::text as row from recurring_items r
      union all select row_to_json(c)::text from categorization_rules c
      union all select row_to_json(m)::text from month_closes m
      union all select row_to_json(i)::text from imports i
      union all select row_to_json(t)::text from transactions t
      union all select row_to_json(k)::text from crypto_wallet_keys k
      union all select row_to_json(p)::text from payslips p
      union all select row_to_json(w)::text from assistant_words w`)
    return rows.map((r) => r.row).join('\n')
  }

  it('moves the other copies of labels and names too; the screens read the same text (#839)', async () => {
    await asOwner(async (owner) => {
      const { walletId } = await seedCopies(owner)
      expect(await dumpCopies(owner.tx)).toContain('BOULANGERIEZ')

      const cookies = await login()
      const cookie = cookieOf(cookies)
      await call('GET', '/api/transactions', { cookie })
      expect(await movedAt(owner.tx, owner.id)).not.toBeNull()
      for (const value of await rawValues(owner.tx)) {
        expect(value).toMatch(/^ut:v1:/)
      }
      const after = await dumpCopies(owner.tx)
      for (const secret of SECRETS) expect(after).not.toContain(secret)

      const recurring = await call('GET', '/api/recurring', { cookie })
      expect(recurring.statusCode, recurring.body).toBe(200)
      expect(recurring.body).toContain(MERCHANT)
      const rules = await call('GET', '/api/categorization-rules', { cookie })
      expect(rules.statusCode, rules.body).toBe(200)
      expect(rules.body).toContain('BOULANGERIEZ')
      const keys = await call('GET', `/api/accounts/${walletId}/wallet-keys`, {
        cookie,
      })
      expect(keys.statusCode, keys.body).toBe(200)
      expect(keys.body).toContain(ENVELOPE)
      const payslips = await call('GET', '/api/payslips', { cookie })
      expect(payslips.statusCode, payslips.body).toBe(200)
      expect(payslips.body).toContain(CONTACT)
      const taught = await call('GET', '/api/assistant/words', { cookie })
      expect(taught.json()).toMatchObject({
        items: [{ word: WORDS, name: MERCHANT }],
      })

      // A second payslip of the same employer and month is still refused:
      // its keyed hash moved with it.
      const again = await call('POST', '/api/payslips', {
        cookie,
        payload: {
          payMonth: '2026-11',
          employer: CONTACT,
          grossCents: 300_000,
          netBeforeTaxCents: 235_000,
          incomeTaxCents: 15_000,
          netPaidCents: 220_000,
          netTaxableCents: 245_000,
          paidOn: '2026-11-28',
        },
      })
      expect(again.statusCode, again.body).toBe(409)
    })
  })

  it('writes new text under the key and keeps contact names unique', async () => {
    await asOwner(async (owner) => {
      const cookies = await login()
      const cookie = cookieOf(cookies)
      const created = await call('POST', '/api/transactions/manual', {
        cookie,
        payload: {
          amountCents: 350,
          accountId: owner.accountId,
          label: LABEL,
          note: NOTE,
        },
      })
      expect(created.statusCode, created.body).toBe(201)
      expect(created.json()).toMatchObject({ rawLabel: LABEL, note: NOTE })
      const contact = await call('POST', '/api/contacts', {
        cookie,
        payload: { name: CONTACT, matchLabels: [WORDS] },
      })
      expect(contact.statusCode, contact.body).toBe(201)
      const again = await call('POST', '/api/contacts', {
        cookie,
        payload: { name: CONTACT.toUpperCase() },
      })
      expect(again.statusCode).toBe(409)

      for (const value of await rawValues(owner.tx)) {
        expect(value).toMatch(/^ut:v1:/)
      }
      const after = await dump(owner.tx)
      for (const secret of SECRETS) expect(after).not.toContain(secret)
    })
  })

  it('refuses clear text once the user moved', async () => {
    await asOwner(async (owner) => {
      const cookies = await login()
      await call('GET', '/api/transactions', { cookie: cookieOf(cookies) })
      expect(await movedAt(owner.tx, owner.id)).not.toBeNull()
      // Written without the key (no request): clear text, refused.
      const refused = (error: unknown) =>
        String((error as { cause?: unknown }).cause ?? error)
      await expect(
        owner.tx.transaction((sp) => seedBefore({ ...owner, tx: sp })),
      ).rejects.toSatisfy((error) =>
        /must be under the user's key/.test(refused(error)),
      )
      await expect(
        owner.tx.transaction((sp) =>
          sp.execute(sql`insert into envelopes (name) values (${'Clair'})`),
        ),
      ).rejects.toSatisfy((error) =>
        /envelopes\.name must be under the user's key/.test(refused(error)),
      )
    })
  })

  it('a session without the key reads « Verrouillé » and cannot write', async () => {
    await asOwner(async (owner) => {
      await seedBefore(owner)
      const cookies = await login()
      await call('GET', '/api/transactions', { cookie: cookieOf(cookies) })
      const locked = cookieOf(cookies, 'data_key')
      const list = await call('GET', '/api/transactions', { cookie: locked })
      expect(list.statusCode, list.body).toBe(200)
      expect(
        list.json<{ items: { rawLabel: string }[] }>().items[0],
      ).toMatchObject({ rawLabel: LOCKED_TEXT, merchant: LOCKED_TEXT })
      const created = await call('POST', '/api/transactions/manual', {
        cookie: locked,
        payload: { amountCents: 350, accountId: owner.accountId, label: 'X' },
      })
      expect(created.statusCode).toBe(423)
    })
  })

  it('changes nothing while the switch is off and the user has not moved', async () => {
    setUserTextEncryption(false)
    try {
      await asOwner(async (owner) => {
        await seedBefore(owner)
        const cookies = await login()
        const list = await call('GET', '/api/transactions', {
          cookie: cookieOf(cookies),
        })
        expect(list.statusCode).toBe(200)
        expect(await movedAt(owner.tx, owner.id)).toBeNull()
        expect(await dump(owner.tx)).toContain('BOULANGERIEZ')
      })
    } finally {
      setUserTextEncryption(true)
    }
  })
})
