import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_ROLE } from '#/database/app-role'
import type { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { databaseAccessesTable } from './database-access.schema'
import { TransparencyService } from './transparency.service'

/**
 * The database access log (#743, migration `database_access_log`): what a connection is
 * recorded as, and the rules of the table. The login event trigger itself
 * needs Postgres 17 and a new connection: checked on staging (a psql session
 * shows up in Réglages). Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000)

describe.skipIf(!process.env.DATABASE_URL)('database access log', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await tx.delete(databaseAccessesTable)
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** As in production: the API signs in as `capi_app`. */
  const appRoleSignsIn = (tx: Tx) =>
    tx.execute(sql.raw(`ALTER ROLE ${APP_ROLE} LOGIN`))

  async function recordAs(tx: Tx, applicationName: string) {
    await tx.execute(
      sql`SELECT set_config('application_name', ${applicationName}, true)`,
    )
    await tx.execute(sql`SELECT record_database_access()`)
  }

  const lines = (tx: Tx) =>
    tx
      .select({
        kind: databaseAccessesTable.kind,
        role: databaseAccessesTable.role,
      })
      .from(databaseAccessesTable)

  it('records nothing where the API does not sign in as capi_app (dev, specs)', async () => {
    await inRollback(async (tx) => {
      await tx.execute(sql.raw(`ALTER ROLE ${APP_ROLE} NOLOGIN`))
      await recordAs(tx, 'psql')
      expect(await lines(tx)).toEqual([])
    })
  })

  it('files each connection by its application name, with its role only', async () => {
    await inRollback(async (tx) => {
      await appRoleSignsIn(tx)
      for (const name of [
        'psql',
        'pg_dump',
        'capi-migrate',
        'capi-backup',
        '',
      ]) {
        await recordAs(tx, name)
      }
      const [{ role }] = await tx.execute<{ role: string }>(
        sql`SELECT session_user AS role`,
      )
      expect((await lines(tx)).map((l) => l.kind).sort()).toEqual(
        ['backup', 'deploy', 'direct', 'direct', 'dump'].sort(),
      )
      expect(new Set((await lines(tx)).map((l) => l.role))).toEqual(
        new Set([role]),
      )
    })
  })

  it('never records the database healthcheck (pg_isready every 5 s)', async () => {
    await inRollback(async (tx) => {
      await appRoleSignsIn(tx)
      await recordAs(tx, 'capi-healthcheck')
      expect(await lines(tx)).toEqual([])
    })
  })

  it('never records the API itself', async () => {
    await inRollback(async (tx) => {
      await appRoleSignsIn(tx)
      // `session_user` cannot change in a session: the rule is in the
      // function, checked by its text.
      const [{ source }] = await tx.execute<{ source: string }>(sql`
        SELECT prosrc AS source FROM pg_proc WHERE proname = 'record_database_access'
      `)
      expect(source).toContain(`session_user = '${APP_ROLE}'`)
    })
  })

  it('never changes a line', async () => {
    await inRollback(async (tx) => {
      await appRoleSignsIn(tx)
      await recordAs(tx, 'psql')
      await expect(
        tx.transaction(async (nested) => {
          await nested.update(databaseAccessesTable).set({ kind: 'deploy' })
        }),
      ).rejects.toMatchObject({ cause: { code: '23514' } })
    })
  })

  it('keeps a role name, never free text', async () => {
    await inRollback(async (tx) => {
      await expect(
        tx.transaction(async (nested) => {
          await nested
            .insert(databaseAccessesTable)
            .values({ kind: 'direct', role: 'x'.repeat(64) })
        }),
      ).rejects.toMatchObject({ cause: { code: '23514' } })
    })
  })

  it('lets the API read the log, never write it', async () => {
    await inRollback(async (tx) => {
      await tx.execute(sql.raw(`SET LOCAL ROLE ${APP_ROLE}`))
      await expect(lines(tx)).resolves.toEqual([])
      await expect(
        tx.transaction(async (nested) => {
          await nested
            .insert(databaseAccessesTable)
            .values({ kind: 'direct', role: 'someone' })
        }),
      ).rejects.toMatchObject({ cause: { code: '42501' } })
      await expect(
        tx.transaction(async (nested) => {
          await nested.delete(databaseAccessesTable)
        }),
      ).rejects.toMatchObject({ cause: { code: '42501' } })
    })
  })

  it('shows users the direct accesses and copies only, newest first', async () => {
    await inRollback(async (tx) => {
      await tx.insert(databaseAccessesTable).values([
        { kind: 'direct', role: 'admin', createdAt: daysAgo(30) },
        { kind: 'deploy', role: 'admin' },
        { kind: 'backup', role: 'admin' },
        { kind: 'dump', role: 'admin' },
        // Older than 12 months: no longer shown.
        {
          kind: 'direct',
          role: 'admin',
          createdAt: daysAgo(400),
        },
      ])
      const service = new TransparencyService({
        db: tx,
      } as unknown as DatabaseService)
      const { accesses, months } = await service.databaseAccesses()
      expect(months).toBe(12)
      expect(accesses.map((a) => a.kind)).toEqual(['dump', 'direct'])
    })
  })

  it('fires on every sign-in (Postgres 17 only)', async () => {
    const [{ version }] = await db.execute<{ version: string }>(
      sql`SELECT current_setting('server_version_num') AS version`,
    )
    if (Number(version) < 170000) return
    const [{ on }] = await db.execute<{ on: boolean }>(sql`
        SELECT EXISTS (SELECT 1 FROM pg_event_trigger
          WHERE evtname = 'database_access_on_login' AND evtevent = 'login'
            AND evtenabled <> 'D') AS on
      `)
    expect(on).toBe(true)
  })
})
