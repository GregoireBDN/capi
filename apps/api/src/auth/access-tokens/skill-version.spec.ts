import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { oauthClientsTable, oauthGrantsTable } from '#/auth/oauth/oauth.schema'
import * as schema from '#/database/schema'
import { personalAccessTokensTable } from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { SkillVersionService } from './skill-version'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const VERSION = '2026-12-13.1a2b3c4'

/** #1057: the Skill version an assistant reports, kept on its own access. */
describe.skipIf(!process.env.DATABASE_URL)('Skill version (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(() => client.end())

  async function user(tx: Tx, email: string): Promise<string> {
    const [row] = await tx
      .insert(usersTable)
      .values({ ...acceptedTerms(), email, name: 'Owner' })
      .returning({ id: usersTable.id })
    return row!.id
  }

  async function token(tx: Tx, userId: string, n: string): Promise<string> {
    const [row] = await tx
      .insert(personalAccessTokensTable)
      .values({
        userId,
        name: 'Claude sur Mac',
        tokenHash: n.repeat(64),
        tokenPrefix: 'fin_pat_x',
        scope: 'read',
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
        scope: 'read',
        resource: 'https://example.test/mcp',
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: oauthGrantsTable.id })
    return row!.id
  }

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

  it('keeps it on the token or the connected app that reported it', () =>
    inRollback(async (tx) => {
      const service = new SkillVersionService({ db: tx } as never)
      const owner = await user(tx, 'owner@example.test')
      const mine = await token(tx, owner, 'a')
      const other = await token(tx, owner, 'b')
      const app = await grant(tx, owner)

      await service.record(owner, { id: mine }, VERSION)
      await service.record(owner, { id: app, kind: 'oauth' }, VERSION)

      const versions = await tx
        .select({
          id: personalAccessTokensTable.id,
          v: personalAccessTokensTable.skillVersion,
        })
        .from(personalAccessTokensTable)
        .where(eq(personalAccessTokensTable.userId, owner))
      expect(new Map(versions.map((r) => [r.id, r.v]))).toEqual(
        new Map([
          [mine, VERSION],
          [other, null],
        ]),
      )
      const [grantRow] = await tx
        .select({ v: oauthGrantsTable.skillVersion })
        .from(oauthGrantsTable)
        .where(eq(oauthGrantsTable.id, app))
      expect(grantRow?.v).toBe(VERSION)
    }))

  it('never writes on another user’s access', () =>
    inRollback(async (tx) => {
      const service = new SkillVersionService({ db: tx } as never)
      const owner = await user(tx, 'owner@example.test')
      const stranger = await user(tx, 'other@example.test')
      const theirs = await token(tx, stranger, 'c')
      await service.record(owner, { id: theirs }, VERSION)
      const [row] = await tx
        .select({ v: personalAccessTokensTable.skillVersion })
        .from(personalAccessTokensTable)
        .where(eq(personalAccessTokensTable.id, theirs))
      expect(row?.v).toBeNull()
    }))

  it.each(['latest', '2026-12-13', '2026-12-13.1A2B3C4', `${VERSION}x`])(
    'refuses %s as a version, in the database too',
    (bad) =>
      inRollback(async (tx) => {
        const owner = await user(tx, 'owner@example.test')
        const id = await token(tx, owner, 'd')
        const app = await grant(tx, owner)
        await expect(
          tx.transaction((n) =>
            n
              .update(personalAccessTokensTable)
              .set({ skillVersion: bad })
              .where(eq(personalAccessTokensTable.id, id)),
          ),
        ).rejects.toThrow()
        await expect(
          tx.transaction((n) =>
            n
              .update(oauthGrantsTable)
              .set({ skillVersion: bad })
              .where(eq(oauthGrantsTable.id, app)),
          ),
        ).rejects.toThrow()
      }),
  )
})
