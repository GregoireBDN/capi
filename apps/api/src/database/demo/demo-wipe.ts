import { sql } from 'drizzle-orm'
import type { DemoDb } from './demo-context'

/** True when the database already holds an account or a user. */
export async function hasExistingData(db: DemoDb): Promise<boolean> {
  const [row] = await db.execute<{ found: boolean }>(
    sql`select exists (select 1 from users) or exists (select 1 from accounts) as found`,
  )
  return Boolean(row?.found)
}

/**
 * Empties every table of the `public` schema (migrations live in the
 * `drizzle` schema and are kept). Only ever called on a database that
 * `assertDemoTarget` accepted.
 */
export async function wipeAllData(db: DemoDb): Promise<number> {
  const tables = await db.execute<{ name: string }>(
    sql`select tablename as name from pg_tables where schemaname = 'public' order by tablename`,
  )
  const names = tables.map((t) => t.name)
  if (names.length === 0) return 0
  await db.execute(
    sql.raw(
      `truncate table ${names.map((n) => `"public"."${n.replaceAll('"', '""')}"`).join(', ')} restart identity cascade`,
    ),
  )
  return names.length
}

// --- PRNG -------------------------------------------------------------------

// --- Generator --------------------------------------------------------------
