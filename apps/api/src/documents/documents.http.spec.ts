import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { AccessTokensService } from '#/auth/access-tokens/access-tokens.service'
import { refreshTokensTable } from '#/auth/auth.schema'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import * as schema from '#/database/schema'
import { unzip } from '#/data-export/zip'
import { registerMultipart } from '#/imports/upload/multipart'
import { UserService } from '#/user/user.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { DocumentStorage } from './document-storage'
import { documentsTable } from './documents.schema'
import { accountsTable } from '#/accounts/accounts.schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { transactionsTable } from '#/transactions/transactions.schema'
import { recurringItemsTable } from '#/recurring/recurring.schema'

/**
 * The document vault (#789) through the real Nest + Fastify stack and the
 * test database: nothing in clear on disk or in the database, a closed
 * vault answers 423, the same PDF is kept once, a document filed without
 * the data key is settled at the next unlock, and the files go with the
 * account. Each test runs in a rolled-back transaction; files go to a
 * throwaway directory.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')
const EMAIL = 'vault-owner@example.test'
const PASSWORD = 'correct horse battery staple'
const SECRET_TITLE = 'Relevé synthétique novembre'
const SECRET_TEXT = 'SYNTHETIC-STATEMENT-CONTENT'

interface Session {
  cookie: string
  cookies: Record<string, string>
}

/** A small synthetic PDF; `salt` makes another one. */
function pdf(salt = 'a'): Buffer {
  return Buffer.from(
    `%PDF-1.4\n% ${SECRET_TEXT} ${salt}\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n`,
    'latin1',
  )
}

/** A small synthetic JPEG (its first bytes are enough); `salt` makes another one. */
function photo(salt = 'a'): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.from(`SYNTHETIC-RECEIPT ${salt}`.padEnd(64, '.'), 'latin1'),
    Buffer.from([0xff, 0xd9]),
  ])
}

function multipart(fields: Record<string, string>, file?: Buffer) {
  const boundary = `----capi${randomBytes(8).toString('hex')}`
  const parts: Buffer[] = []
  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    )
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="doc.pdf"\r\nContent-Type: application/pdf\r\n\r\n`,
      ),
      file,
      Buffer.from('\r\n'),
    )
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`))
  return {
    payload: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  }
}

describe.skipIf(!process.env.DATABASE_URL)('Document vault (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let passwordHash: string
  let root: string

  beforeAll(async () => {
    client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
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
    root = mkdtempSync(join(tmpdir(), 'capi-vault-'))
    app.get(DocumentStorage).useRoot(root)
    passwordHash = await bcrypt.hash(PASSWORD, 4)
  })

  afterAll(async () => {
    await app?.close()
    await client?.end()
    if (root) rmSync(root, { recursive: true, force: true })
  })

  let ipCounter = 0
  const nextIp = () => {
    ipCounter += 1
    return `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  function call(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    {
      cookie,
      bearer,
      payload,
      contentType,
    }: {
      cookie?: string
      bearer?: string
      payload?: object | Buffer
      contentType?: string
    } = {},
  ) {
    return app.inject({
      method,
      url,
      remoteAddress: nextIp(),
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        ...(contentType ? { 'content-type': contentType } : {}),
      },
      payload: payload as never,
    })
  }

  function session(res: { cookies: { name: string; value: string }[] }) {
    const cookies = Object.fromEntries(
      res.cookies.filter((c) => c.value).map((c) => [c.name, c.value]),
    )
    return {
      cookies,
      cookie: Object.entries(cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join('; '),
    }
  }

  /** The same session without its data key cookie. */
  const withoutKey = (s: Session): Session => {
    const cookies = { ...s.cookies }
    delete cookies['data_key']
    return {
      cookies,
      cookie: Object.entries(cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join('; '),
    }
  }

  async function asOwner(fn: (owner: { id: string; tx: Db }) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [owner] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: EMAIL,
            name: 'Vault Owner',
            passwordHash,
            emailVerifiedAt: new Date(),
          })
          .returning({ id: usersTable.id })
        await tx.execute(
          sql`select set_config('app.user_id', ${owner.id}, true)`,
        )
        await fn({ id: owner.id, tx })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  async function login(): Promise<Session> {
    const res = await call('POST', '/api/auth/login', {
      payload: { email: EMAIL, password: PASSWORD },
    })
    expect(res.statusCode, res.body).toBe(200)
    return session(res)
  }

  async function file(
    s: Session,
    content: Buffer,
    fields: Record<string, string> = {
      kind: 'bank_statement',
      title: SECRET_TITLE,
    },
  ) {
    const body = multipart(fields, content)
    return call('POST', '/api/documents', {
      cookie: s.cookie,
      payload: body.payload,
      contentType: body.contentType,
    })
  }

  const unlock = (s: Session) =>
    call('POST', '/api/vault/unlock', { cookie: s.cookie })

  it('keeps nothing in clear, answers 423 while closed and the PDF once open', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const closed = await call('GET', '/api/documents', { cookie: s.cookie })
      expect(closed.statusCode).toBe(423)
      expect(closed.json<{ message: string[] }>().message).toContain(
        'Vault locked',
      )

      // Filing needs no open vault.
      const filed = await file(s, pdf())
      expect(filed.statusCode, filed.body).toBe(201)
      const { id, duplicate } = filed.json<{ id: string; duplicate: boolean }>()
      expect(duplicate).toBe(false)

      // On disk: encrypted, named by its id only.
      const onDisk = readFileSync(join(root, owner.id, id))
      expect(onDisk.subarray(0, 8).toString()).toBe('CAPIDOC1')
      expect(onDisk.includes(SECRET_TEXT)).toBe(false)
      expect(onDisk.includes('%PDF')).toBe(false)
      // In the database: neither the title nor a key in clear.
      const dump = JSON.stringify(
        await currentTx!.select().from(documentsTable),
      )
      expect(dump).not.toContain('Relev')
      expect(dump).toContain('uk:v1:')
      expect(dump).toContain('dt:v1:')

      const opened = await unlock(s)
      expect(opened.statusCode, opened.body).toBe(200)
      expect(opened.json()).toMatchObject({ open: true, count: 1 })

      const list = await call('GET', '/api/documents', { cookie: s.cookie })
      expect(list.statusCode).toBe(200)
      expect(list.json()).toEqual([
        expect.objectContaining({
          id,
          title: SECRET_TITLE,
          kind: 'bank_statement',
        }),
      ])
      const read = await call('GET', `/api/documents/${id}/file`, {
        cookie: s.cookie,
      })
      expect(read.statusCode).toBe(200)
      expect(read.headers['content-type']).toBe('application/pdf')
      expect(read.headers['cache-control']).toBe('no-store')
      expect(read.rawPayload.equals(pdf())).toBe(true)
    })
  })

  it('tells Capi a title only while the vault is open (#1713)', async () => {
    await asOwner(async ({ tx }) => {
      await switchEveryModuleOn(tx)
      const s = await login()
      await file(s, pdf())
      const ask = async () => {
        const res = await call('POST', '/api/assistant/ask', {
          cookie: s.cookie,
          payload: { question: 'mes documents' },
        })
        expect(res.statusCode, res.body).toBe(200)
        return res.body
      }
      expect(await ask()).not.toContain(SECRET_TITLE)
      await unlock(s)
      expect(await ask()).toContain(SECRET_TITLE)
      await call('POST', '/api/vault/lock', { cookie: s.cookie })
      expect(await ask()).not.toContain(SECRET_TITLE)
    })
  })

  it('keeps the same PDF once and refuses what is not a PDF', async () => {
    await asOwner(async () => {
      const s = await login()
      const first = (await file(s, pdf())).json<{ id: string }>()
      const again = await file(s, pdf())
      expect(again.statusCode).toBe(201)
      expect(again.json()).toEqual({ id: first.id, duplicate: true })
      const other = await file(s, pdf('b'))
      expect(other.json<{ duplicate: boolean }>().duplicate).toBe(false)
      expect(await currentTx!.$count(documentsTable)).toBe(2)

      const text = await file(s, Buffer.from('date;amount;label\n'))
      expect(text.statusCode).toBe(400)
      expect(text.json<{ message: string[] }>().message).toContain('Not a PDF')
    })
  })

  /** One operation of `userId`, entered by hand. */
  async function operation(tx: Db, userId: string): Promise<string> {
    const [account] = await tx
      .insert(accountsTable)
      .values({ userId, name: 'Compte fictif', type: 'checking' })
      .returning({ id: accountsTable.id })
    const [row] = await tx
      .insert(transactionsTable)
      .values(
        await bankRows(tx, {
          userId,
          accountId: account.id,
          bookingDate: '2026-11-20',
          amountCents: -1508,
          rawLabel: 'Supérette fictive',
          kind: 'expense',
          manual: true,
          dedupeHash: randomBytes(16).toString('hex'),
        }),
      )
      .returning({ id: transactionsTable.id })
    return row.id
  }

  it('files a receipt photo on an operation, one per operation, kept when the operation goes (#889)', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const tx = currentTx!
      const opId = await operation(tx, owner.id)
      const receipt = { kind: 'receipt', title: 'Ticket', transactionId: opId }

      const filed = await file(s, photo(), receipt)
      expect(filed.statusCode, filed.body).toBe(201)
      const { id } = filed.json<{ id: string }>()
      const seen = await call('GET', '/api/transactions', { cookie: s.cookie })
      expect(
        seen.json<{ items: { id: string; receiptId: string }[] }>().items,
      ).toEqual([expect.objectContaining({ id: opId, receiptId: id })])

      // A photo is a receipt only; a receipt is a PDF or a photo.
      const notReceipt = await file(s, photo('b'), {
        kind: 'other',
        title: 'Photo',
      })
      expect(notReceipt.statusCode).toBe(400)
      const svg = await file(
        s,
        Buffer.from('<svg xmlns="x"></svg>'.repeat(3)),
        receipt,
      )
      expect(svg.json<{ message: string[] }>().message).toContain(
        'Not a PDF or a photo',
      )

      // Another one for the same operation: the first stays, unlinked.
      const second = (await file(s, pdf('r'), receipt)).json<{ id: string }>()
      const rows = await tx
        .select({ id: documentsTable.id, op: documentsTable.transactionId })
        .from(documentsTable)
      expect(rows).toEqual(
        expect.arrayContaining([
          { id, op: null },
          { id: second.id, op: opId },
        ]),
      )

      // Opened in clear with its own type, once the vault is open.
      expect((await unlock(s)).statusCode).toBe(200)
      const read = await call('GET', `/api/documents/${id}/file`, {
        cookie: s.cookie,
      })
      expect(read.headers['content-type']).toBe('image/jpeg')
      expect(read.headers['content-disposition']).toContain('Ticket.jpg')
      expect(read.rawPayload.equals(photo())).toBe(true)

      // The editor takes it off: the receipt stays in the vault.
      const detached = await call('POST', `/api/transactions/${opId}/edit`, {
        cookie: s.cookie,
        payload: { detachReceipt: true },
      })
      expect(detached.statusCode, detached.body).toBe(200)
      expect(detached.json<{ receiptId: null }>().receiptId).toBeNull()
      expect(await tx.$count(documentsTable)).toBe(2)

      // Filed again on the operation, the same photo is linked, not kept twice.
      const again = await file(s, photo(), receipt)
      expect(again.json()).toEqual({ id, duplicate: true })
      // Deleting the operation keeps the receipt, unlinked.
      await tx.delete(transactionsTable).where(eq(transactionsTable.id, opId))
      const [kept] = await tx
        .select({ op: documentsTable.transactionId })
        .from(documentsTable)
        .where(eq(documentsTable.id, id))
      expect(kept.op).toBeNull()
    })
  })

  /** One cancelled subscription of `userId` (ended 30 November). */
  async function cancelled(tx: Db, userId: string): Promise<string> {
    const [account] = await tx
      .insert(accountsTable)
      .values({ userId, name: 'Compte fictif', type: 'checking' })
      .returning({ id: accountsTable.id })
    const [item] = await tx
      .insert(recurringItemsTable)
      .values({
        userId,
        accountId: account.id,
        merchantKey: 'assurance fictive',
        direction: 'debit',
        name: 'Assurance fictive',
        status: 'confirmed',
        isFixedCost: true,
        cadence: 'monthly',
        amountType: 'fixed',
        typicalAmountCents: 799,
        confidence: 0.9,
        lastSeenDate: '2026-11-05',
        endedOn: '2026-11-30',
      })
      .returning({ id: recurringItemsTable.id })
    return item.id
  }

  it('files a cancellation proof on a subscription, one per subscription, kept when it goes (#948)', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const tx = currentTx!
      const itemId = await cancelled(tx, owner.id)
      const proof = {
        kind: 'cancellation',
        title: 'Preuve de résiliation',
        recurringItemId: itemId,
      }

      const filed = await file(s, pdf('c'), proof)
      expect(filed.statusCode, filed.body).toBe(201)
      const { id } = filed.json<{ id: string }>()
      const seen = await call('GET', '/api/recurring', { cookie: s.cookie })
      expect(
        seen
          .json<{ id: string; cancellationProofId: string | null }[]>()
          .find((item) => item.id === itemId)?.cancellationProofId,
      ).toBe(id)

      // A photo is accepted; only a cancellation proof names a subscription.
      const wrongKind = await file(s, pdf('d'), {
        ...proof,
        kind: 'other',
      })
      expect(wrongKind.statusCode).toBe(400)

      // Another one for the same subscription: the first stays, unlinked.
      const second = await file(s, photo('c'), proof)
      expect(second.statusCode, second.body).toBe(201)
      const secondId = second.json<{ id: string }>().id
      const rows = await tx
        .select({
          id: documentsTable.id,
          item: documentsTable.recurringItemId,
        })
        .from(documentsTable)
      expect(rows).toEqual(
        expect.arrayContaining([
          { id, item: null },
          { id: secondId, item: itemId },
        ]),
      )

      // Taken off: it stays in the vault, the vault need not be open.
      const unlinked = await call('DELETE', `/api/documents/${secondId}/link`, {
        cookie: s.cookie,
      })
      expect(unlinked.statusCode, unlinked.body).toBe(204)
      expect(await tx.$count(documentsTable)).toBe(2)

      // Filed again, the same PDF is linked, not kept twice.
      const again = await file(s, pdf('c'), proof)
      expect(again.json()).toEqual({ id, duplicate: true })
      // Deleting the subscription keeps the proof, unlinked.
      await tx
        .delete(recurringItemsTable)
        .where(eq(recurringItemsTable.id, itemId))
      const [kept] = await tx
        .select({ item: documentsTable.recurringItemId })
        .from(documentsTable)
        .where(eq(documentsTable.id, id))
      expect(kept.item).toBeNull()
    })
  })

  it('never links another user’s subscription (#948)', async () => {
    await asOwner(async () => {
      const s = await login()
      const tx = currentTx!
      const [other] = await tx
        .insert(usersTable)
        .values({
          ...acceptedTerms(),
          email: 'other-proof@example.test',
          name: 'Other',
          passwordHash,
        })
        .returning({ id: usersTable.id })
      const theirs = await cancelled(tx, other.id)
      const res = await file(s, pdf(), {
        kind: 'cancellation',
        title: 'Preuve',
        recurringItemId: theirs,
      })
      expect(res.statusCode).toBe(400)
      expect(await tx.$count(documentsTable)).toBe(0)
    })
  })

  it('never links another user’s operation (#889)', async () => {
    await asOwner(async () => {
      const s = await login()
      const tx = currentTx!
      const [other] = await tx
        .insert(usersTable)
        .values({
          ...acceptedTerms(),
          email: 'other-receipt@example.test',
          name: 'Other',
          passwordHash,
        })
        .returning({ id: usersTable.id })
      const theirs = await operation(tx, other.id)
      const res = await file(s, photo(), {
        kind: 'receipt',
        title: 'Ticket',
        transactionId: theirs,
      })
      expect(res.statusCode).toBe(400)
      expect(await tx.$count(documentsTable)).toBe(0)
    })
  })

  it('needs the data key to open, seals what is filed without it and settles it at unlock', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const keyless = withoutKey(s)
      const opened = await unlock(keyless)
      expect(opened.statusCode).toBe(423)
      expect(opened.json<{ message: string[] }>().message).toContain(
        'Data key locked',
      )

      const kept = (await file(s, pdf())).json<{ id: string }>()
      // Filed by a session without the data key: sealed, no hash yet.
      const sealedSame = await file(keyless, pdf())
      const sealedNew = await file(keyless, pdf('c'))
      expect(sealedSame.json()).toMatchObject({ duplicate: false })
      const rows = await currentTx!.select().from(documentsTable)
      expect(rows.filter((r) => r.fileKey.startsWith('pk:v1:'))).toHaveLength(2)
      expect(rows.filter((r) => r.contentHash === null)).toHaveLength(2)

      expect((await unlock(s)).statusCode).toBe(200)
      const after = await currentTx!.select().from(documentsTable)
      // The copy of a kept PDF is dropped with its file; the other settled.
      expect(after.map((r) => r.id).sort()).toEqual(
        [kept.id, sealedNew.json<{ id: string }>().id].sort(),
      )
      expect(after.every((r) => r.fileKey.startsWith('uk:v1:'))).toBe(true)
      expect(after.every((r) => r.contentHash !== null)).toBe(true)
      expect(readdirSync(join(root, owner.id)).sort()).toEqual(
        after.map((r) => r.id).sort(),
      )
    })
  })

  it('lets a write token file a PDF, sealed, and never read the vault (#794)', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      // Even a token that carries the data key (#748) files sealed.
      const dataKey = await app
        .get(UserKeysService)
        .sessionDataKey(
          owner.id,
          s.cookies['refresh_token'],
          s.cookies['data_key'],
        )
      expect(dataKey).not.toBeNull()
      const tokens = app.get(AccessTokensService)
      const writer = await tokens.create(
        owner.id,
        { name: 'MCP', scope: 'write' },
        new Date(),
        dataKey,
      )
      const reader = await tokens.create(
        owner.id,
        { name: 'Lecture', scope: 'read' },
        new Date(),
        dataKey,
      )
      const fields = {
        kind: 'payslip',
        title: 'Fiche de paie synthétique',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
      }
      const body = multipart(fields, pdf('mcp'))
      const byReader = await call('POST', '/api/documents', {
        bearer: reader.token,
        payload: body.payload,
        contentType: body.contentType,
      })
      expect(byReader.statusCode).toBe(403)

      const filed = await call('POST', '/api/documents', {
        bearer: writer.token,
        payload: body.payload,
        contentType: body.contentType,
      })
      expect(filed.statusCode, filed.body).toBe(201)
      expect(filed.json()).toMatchObject({ duplicate: false })
      const [row] = await currentTx!.select().from(documentsTable)
      expect(row.fileKey.startsWith('pk:v1:')).toBe(true)
      expect(row.contentHash).toBeNull()
      expect(row).toMatchObject({ kind: 'payslip', periodStart: '2026-11-01' })

      // Not even an unlocked vault lets a token in: every other route is
      // session only.
      expect((await unlock(s)).statusCode).toBe(200)
      const id = row.id
      for (const token of [writer.token, reader.token]) {
        for (const [method, url] of [
          ['GET', '/api/vault'],
          ['POST', '/api/vault/unlock'],
          ['POST', '/api/vault/lock'],
          ['GET', '/api/documents'],
          ['GET', `/api/documents/${id}/file`],
          ['PATCH', `/api/documents/${id}`],
          ['DELETE', `/api/documents/${id}`],
        ] as const) {
          const res = await call(method, url, {
            bearer: token,
            ...(method === 'PATCH' ? { payload: { title: 'x' } } : {}),
          })
          expect(res.statusCode, `${method} ${url}`).toBe(403)
          expect(res.body).not.toContain('Fiche de paie')
        }
      }
      // The owner reads it, settled by the unlock.
      const list = await call('GET', '/api/documents', { cookie: s.cookie })
      expect(list.json()).toEqual([
        expect.objectContaining({ id, title: 'Fiche de paie synthétique' }),
      ])
    })
  })

  it('closes after 5 minutes without use and at sign-out', async () => {
    await asOwner(async () => {
      const s = await login()
      await file(s, pdf())
      expect((await unlock(s)).statusCode).toBe(200)
      expect(
        (await call('GET', '/api/documents', { cookie: s.cookie })).statusCode,
      ).toBe(200)

      await currentTx!
        .update(refreshTokensTable)
        .set({ vaultOpenUntil: new Date(Date.now() - 1000) })
      expect(
        (await call('GET', '/api/documents', { cookie: s.cookie })).statusCode,
      ).toBe(423)

      expect((await unlock(s)).statusCode).toBe(200)
      await call('POST', '/api/auth/logout', { cookie: s.cookie })
      const tokens = await currentTx!
        .select({ until: refreshTokensTable.vaultOpenUntil })
        .from(refreshTokensTable)
      expect(tokens.every((t) => t.until === null)).toBe(true)

      // Another session never shares an open vault.
      const other = await login()
      expect(
        (await call('GET', '/api/documents', { cookie: other.cookie }))
          .statusCode,
      ).toBe(423)
    })
  })

  it('renames and deletes a document with its file, and the account takes them all', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const { id } = (await file(s, pdf())).json<{ id: string }>()
      const second = (await file(s, pdf('d'))).json<{ id: string }>()
      await unlock(s)
      const renamed = await call('PATCH', `/api/documents/${id}`, {
        cookie: s.cookie,
        payload: { title: 'Autre nom', kind: 'other' },
      })
      expect(renamed.statusCode, renamed.body).toBe(200)
      expect(renamed.json()).toMatchObject({
        title: 'Autre nom',
        kind: 'other',
      })

      const deleted = await call('DELETE', `/api/documents/${id}`, {
        cookie: s.cookie,
      })
      expect(deleted.statusCode).toBe(204)
      expect(existsSync(join(root, owner.id, id))).toBe(false)
      expect(existsSync(join(root, owner.id, second.id))).toBe(true)

      await app.get(UserService).remove(owner.id)
      expect(existsSync(join(root, owner.id))).toBe(false)
    })
  })

  it('puts the PDFs in « Télécharger mes données » only once the vault is open', async () => {
    await asOwner(async () => {
      const s = await login()
      await file(s, pdf(), {
        kind: 'bank_statement',
        title: SECRET_TITLE,
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
      })
      const closed = await call('GET', '/api/data-export', { cookie: s.cookie })
      expect(closed.statusCode, closed.body).toBe(200)
      const without = unzip(closed.rawPayload)
      expect([...without.keys()].some((p) => p.startsWith('documents/'))).toBe(
        false,
      )
      expect(without.get('LISEZMOI.txt')!.toString()).toContain(
        'ouvrez le coffre',
      )
      const csv = without.get('tables/documents.csv')!.toString()
      expect(csv).not.toContain('dt:v1:')
      expect(csv).not.toContain('uk:v1:')

      await unlock(s)
      const open = unzip(
        (await call('GET', '/api/data-export', { cookie: s.cookie }))
          .rawPayload,
      )
      expect(
        open.get(`documents/2026-11-30 ${SECRET_TITLE}.pdf`)?.equals(pdf()),
      ).toBe(true)
    })
  })

  it('holds its rules in the database', async () => {
    await asOwner(async (owner) => {
      const tx = currentTx!
      const row = {
        kind: 'other' as const,
        title: 'dt:v1:AAAA:AAAA',
        sizeBytes: 1,
        fileKey: 'pk:v1:AAAA:AAAA:AAAA',
      }
      const refused = async (
        values: Partial<typeof documentsTable.$inferInsert>,
        constraint: string,
      ) => {
        await expect(
          tx.transaction((nested) =>
            nested.insert(documentsTable).values({ ...row, ...values }),
          ),
        ).rejects.toMatchObject({ cause: { constraint_name: constraint } })
      }
      await refused({ sizeBytes: 10 * 1024 * 1024 + 1 }, 'documents_size')
      await refused({ title: 'clear title' }, 'documents_title_encrypted')
      await refused({ fileKey: 'clear key' }, 'documents_file_key_wrapped')
      await refused(
        { contentHash: 'a'.repeat(64) },
        'documents_hash_once_wrapped',
      )
      await refused(
        { fileKey: 'uk:v1:AAAA:AAAA' },
        'documents_hash_once_wrapped',
      )
      await refused(
        { periodStart: '2026-11-30', periodEnd: '2026-11-01' },
        'documents_period',
      )
      // #889, #948: a photo only as a receipt or a cancellation proof, only
      // a receipt on an operation, and only the types a phone sends.
      await refused({ mediaType: 'image/jpeg' }, 'documents_image_kind')
      await refused(
        { mediaType: 'image/gif' as never, kind: 'receipt' },
        'documents_media_type',
      )
      await refused(
        { transactionId: crypto.randomUUID() },
        'documents_transaction_is_receipt',
      )
      await refused(
        { kind: 'receipt', transactionId: crypto.randomUUID() },
        'documents_transaction_id_owner_fk',
      )
      // #948: only a cancellation proof on a subscription, of its owner.
      await refused(
        { recurringItemId: crypto.randomUUID() },
        'documents_recurring_item_is_cancellation',
      )
      await refused(
        { kind: 'receipt', recurringItemId: crypto.randomUUID() },
        'documents_recurring_item_is_cancellation',
      )
      await refused(
        { kind: 'cancellation', recurringItemId: crypto.randomUUID() },
        'documents_recurring_item_id_owner_fk',
      )
      // 1 GB per user: 102 documents of 10 MB fit, the next does not.
      await tx.insert(documentsTable).values(
        Array.from({ length: 102 }, () => ({
          ...row,
          sizeBytes: 10 * 1024 * 1024,
        })),
      )
      await refused({ sizeBytes: 10 * 1024 * 1024 }, 'documents_quota')
      await tx.insert(documentsTable).values({ ...row, sizeBytes: 1 })

      // A vault is open on a live session only.
      const [token] = await tx
        .insert(refreshTokensTable)
        .values({
          userId: owner.id,
          familyId: crypto.randomUUID(),
          tokenHash: randomBytes(32).toString('hex'),
          expiresAt: new Date(Date.now() + 60_000),
          vaultOpenUntil: new Date(Date.now() + 60_000),
        })
        .returning({ id: refreshTokensTable.id })
      await tx
        .update(refreshTokensTable)
        .set({ revokedAt: new Date(), revokedReason: 'logout' })
        .where(eq(refreshTokensTable.id, token.id))
      const [revoked] = await tx
        .select({ until: refreshTokensTable.vaultOpenUntil })
        .from(refreshTokensTable)
        .where(eq(refreshTokensTable.id, token.id))
      expect(revoked.until).toBeNull()
    })
  })
})
