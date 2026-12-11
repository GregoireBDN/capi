import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MODULE_IDS } from '@capi/shared/modules'
import type { DatabaseService } from '#/database/database.service'
import { generateDemoData } from '#/database/demo/demo-data'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { usersTable } from '#/user/user.schema'
import { ModulesService } from './modules.service'

/**
 * A switch hides, it never recomputes (ADR 0013 § 1, #980): on the demo's
 * whole data set, every row of the user and every figure the database
 * computes (`transaction_lines`, frozen month reports, balances) are the
 * same with every module off as with every module on. The services read no
 * switch at all (lint rule in `eslint.config.mjs`). Rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const EMAIL = 'modules-figures@capi.test'

describe.skipIf(!process.env.DATABASE_URL)(
  'switching modules keeps data and figures (#980)',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, {
        max: 1,
        onnotice: () => {},
      })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    /** Every row the user owns, table by table, and the computed figures. */
    async function fingerprint(tx: Tx, owner: string) {
      const tables = await tx.execute<{ table_name: string }>(sql`
        select table_name from information_schema.columns
         where table_schema = 'public' and column_name = 'user_id'
           and table_name <> 'user_modules'
         order by table_name`)
      const print: Record<string, string> = {}
      for (const { table_name } of tables) {
        const [row] = await tx.execute<{ digest: string | null }>(
          sql.raw(
            `select md5(string_agg(t::text, '|' order by t::text)) as digest
               from "${table_name}" t where user_id = '${owner}'`,
          ),
        )
        print[table_name] = row.digest ?? ''
      }
      const [lines] = await tx.execute<{ digest: string | null }>(sql`
        select md5(string_agg(l::text, '|' order by l::text)) as digest
          from transaction_lines l`)
      print.transaction_lines = lines.digest ?? ''
      return print
    }

    it('keeps every row and figure with every module off', async () => {
      await db
        .transaction(async (tx) => {
          await generateDemoData(tx, {
            bcryptRounds: 4,
            user: { email: EMAIL, name: 'Figures', seed: 0x980 },
          })
          const [user] = await tx
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(sql`${usersTable.email} = ${EMAIL}`)
          await setOwner(tx, user.id)
          const modules = new ModulesService({
            db: tx,
          } as unknown as DatabaseService)
          const before = await fingerprint(tx, user.id)
          expect(before.transactions).not.toBe('')

          for (const id of MODULE_IDS) await modules.switch(user.id, id, false)
          await tx.execute(sql`set constraints all immediate`)
          expect((await modules.list(user.id)).modules).toEqual(
            MODULE_IDS.map((id) => ({ id, enabled: false })),
          )
          expect(await fingerprint(tx, user.id)).toEqual(before)

          for (const id of MODULE_IDS) await modules.switch(user.id, id, true)
          await tx.execute(sql`set constraints all immediate`)
          expect(await fingerprint(tx, user.id)).toEqual(before)
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }, 120_000)
  },
)
