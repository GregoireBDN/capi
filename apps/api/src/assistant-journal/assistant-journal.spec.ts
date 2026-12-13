import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  assistantActionsTable,
  oauthClientsTable,
  oauthGrantsTable,
  personalAccessTokensTable,
} from '#/database/schema'
import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { AssistantJournalService } from './assistant-journal.service'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const ROW = '0b6f8a52-3c1d-4e8f-9a7b-2d5c6e1f0a9b'

/** #1058: the assistants' journal in the database. Synthetic rows only. */
describe.skipIf(!process.env.DATABASE_URL)('assistant_actions', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(() => client.end())

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function token(tx: Tx, userId: string, n: string): Promise<string> {
    const [row] = await tx
      .insert(personalAccessTokensTable)
      .values({
        userId,
        name: 'Claude sur Mac',
        tokenHash: n.repeat(64),
        tokenPrefix: 'fin_pat_x',
        scope: 'write',
      })
      .returning({ id: personalAccessTokensTable.id })
    return row!.id
  }

  async function grant(tx: Tx, userId: string): Promise<string> {
    const [app] = await tx
      .insert(oauthClientsTable)
      .values({
        clientId: 'client-fictif',
        clientName: 'Claude',
        redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
      })
      .returning({ id: oauthClientsTable.id })
    const [row] = await tx
      .insert(oauthGrantsTable)
      .values({
        userId,
        clientId: app!.id,
        scope: 'write',
        resource: 'https://example.test/mcp',
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: oauthGrantsTable.id })
    return row!.id
  }

  /** `write` is refused by the database, in a savepoint. */
  const refused = (tx: Tx, write: (n: Tx) => Promise<unknown>) =>
    expect(
      tx.transaction((n) => write(n).then(() => undefined)),
    ).rejects.toThrow()

  it('keeps an entry per write, with the access that made it', () =>
    inRollback(async (tx) => {
      const owner = await asSpecOwner(tx)
      const service = new AssistantJournalService({ db: tx } as never)
      const key = await token(tx, owner, 'a')
      const app = await grant(tx, owner)
      const at = new Date('2026-12-13T08:12:00Z')
      await service.record(
        { id: key },
        {
          subject: 'transactions',
          verb: 'changed',
          rowCount: 12,
          rowIds: [ROW],
        },
        at,
      )
      await service.record(
        { id: app, kind: 'oauth' },
        {
          subject: 'months',
          verb: 'closed',
          rowCount: 1,
          rowIds: [],
          month: '2026-11-01',
        },
        new Date(at.getTime() + 60_000),
      )
      const entries = await service.list({ limit: 10 }, at)
      expect(entries).toMatchObject([
        {
          subject: 'months',
          verb: 'closed',
          month: '2026-11',
          access: { kind: 'app', id: app, name: 'Claude', host: 'claude.ai' },
        },
        {
          subject: 'transactions',
          verb: 'changed',
          rowCount: 12,
          rowIds: [ROW],
          month: null,
          access: {
            kind: 'token',
            id: key,
            name: 'Claude sur Mac',
            host: null,
          },
        },
      ])
    }))

  it('forgets entries older than twelve months as it writes', () =>
    inRollback(async (tx) => {
      const owner = await asSpecOwner(tx)
      const service = new AssistantJournalService({ db: tx } as never)
      const key = await token(tx, owner, 'b')
      const entry = {
        subject: 'rules' as const,
        verb: 'added' as const,
        rowCount: 1,
        rowIds: [],
      }
      await service.record({ id: key }, entry, new Date('2025-11-01T10:00:00Z'))
      await service.record({ id: key }, entry, new Date('2026-12-13T10:00:00Z'))
      const left = await tx.select().from(assistantActionsTable)
      expect(left.map((row) => row.createdAt.toISOString())).toEqual([
        '2026-12-13T10:00:00.000Z',
      ])
    }))

  it('never shows another user’s entries (row-level security)', () =>
    inRollback(async (tx) => {
      const owner = await asSpecOwner(tx)
      const service = new AssistantJournalService({ db: tx } as never)
      await asTableOwner(tx, async () => {
        const [other] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'autre@capi.test',
            name: 'Autre',
          })
          .returning({ id: usersTable.id })
        const theirs = await token(tx, other!.id, 'c')
        await tx.insert(assistantActionsTable).values({
          userId: other!.id,
          tokenId: theirs,
          subject: 'transactions',
          verb: 'changed',
          rowCount: 1,
        })
      })
      expect(await service.list({ limit: 10 })).toEqual([])
      expect(await tx.select().from(assistantActionsTable)).toEqual([])
      // Nor can it be written in their name.
      await setOwner(tx, owner)
      const mine = await token(tx, owner, 'd')
      await refused(tx, (n) =>
        n.insert(assistantActionsTable).values({
          userId:
            sql`(select id from users where email = 'autre@capi.test')` as never,
          tokenId: mine,
          subject: 'transactions',
          verb: 'changed',
          rowCount: 1,
        }),
      )
    }))

  describe('refuses', () => {
    const base = {
      subject: 'transactions',
      verb: 'changed',
      rowCount: 1,
    } as const

    it('an entry of no access, or of two', () =>
      inRollback(async (tx) => {
        const owner = await asSpecOwner(tx)
        const key = await token(tx, owner, 'e')
        const app = await grant(tx, owner)
        await refused(tx, (n) => n.insert(assistantActionsTable).values(base))
        await refused(tx, (n) =>
          n
            .insert(assistantActionsTable)
            .values({ ...base, tokenId: key, grantId: app }),
        )
      }))

    it('another user’s token', () =>
      inRollback(async (tx) => {
        await asSpecOwner(tx)
        const theirs = await asTableOwner(tx, async () => {
          const [other] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: 'autre@capi.test',
              name: 'Autre',
            })
            .returning({ id: usersTable.id })
          return token(tx, other!.id, 'f')
        })
        await refused(tx, (n) =>
          n.insert(assistantActionsTable).values({ ...base, tokenId: theirs }),
        )
      }))

    it('a negative count, too many ids, or a month that is not a month review’s first day', () =>
      inRollback(async (tx) => {
        const owner = await asSpecOwner(tx)
        const tokenId = await token(tx, owner, 'g')
        await refused(tx, (n) =>
          n
            .insert(assistantActionsTable)
            .values({ ...base, tokenId, rowCount: -1 }),
        )
        await refused(tx, (n) =>
          n.insert(assistantActionsTable).values({
            ...base,
            tokenId,
            rowIds: Array.from({ length: 501 }, () => ROW),
          }),
        )
        await refused(tx, (n) =>
          n
            .insert(assistantActionsTable)
            .values({ ...base, tokenId, month: '2026-11-01' }),
        )
        await refused(tx, (n) =>
          n.insert(assistantActionsTable).values({
            ...base,
            tokenId,
            subject: 'months',
            month: '2026-11-15',
          }),
        )
      }))

    it('any text: every column is an id, a number, a date or a closed list', async () => {
      const columns = await db.execute<{
        column_name: string
        data_type: string
        udt_name: string
      }>(sql`
        select column_name, data_type, udt_name from information_schema.columns
         where table_schema = 'public' and table_name = 'assistant_actions'
         order by column_name`)
      const types = Object.fromEntries(
        columns.map((c) => [
          c.column_name,
          c.data_type === 'USER-DEFINED' ? 'enum' : c.udt_name,
        ]),
      )
      expect(types).toEqual({
        created_at: 'timestamptz',
        grant_id: 'uuid',
        id: 'uuid',
        month: 'date',
        row_count: 'int4',
        row_ids: '_uuid',
        subject: 'enum',
        token_id: 'uuid',
        updated_at: 'timestamptz',
        user_id: 'uuid',
        verb: 'enum',
      })
    })
  })
})
