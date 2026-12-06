import type postgres from 'postgres'
import { APP_ROLE } from './app-role'

/**
 * What pgaudit logs for a session audited by `ensureAudit` (#754, ADR 0011):
 * reads, writes, schema changes and role or privilege changes. Each line
 * names the class, the command and the table, never the statement nor a value
 * (`pgaudit.log_statement` and `pgaudit.log_parameter` are off server-wide,
 * docker-compose.prod.yml).
 */
export const AUDITED_CLASSES = 'read, write, ddl, role'

/** Whether `pgaudit` is in a `shared_preload_libraries` value. */
export function preloadsPgaudit(sharedPreloadLibraries: string): boolean {
  return sharedPreloadLibraries
    .split(',')
    .map((name) => name.trim().replace(/^"|"$/g, ''))
    .some((name) => name === 'pgaudit')
}

/**
 * Turns pgaudit on for every session that can read the data by hand, and off
 * for the API (#754):
 *
 * - the database: every role signing in to it is audited, the superuser
 *   (psql, a dump, the deploy) and any role made later;
 * - every superuser, in any database;
 * - `capi_app` never: its queries are the app's own, and would flood the log.
 *
 * Only where the server preloads pgaudit (the `capi-db` image in production,
 * staging and previews); elsewhere (dev, CI, specs) it changes nothing and
 * returns false. Idempotent: `migrate.ts` runs it on every deploy, as the
 * owner role, after `ensureAppRole`. Throws when pgaudit is loaded but the
 * role cannot set it (not a superuser): the deploy then fails rather than
 * run unaudited.
 *
 * No `CREATE EXTENSION pgaudit`: its event triggers only add the object's
 * name to DDL lines, and would break every DDL of a rollback to an image
 * without the library.
 */
export async function ensureAudit(sql: postgres.Sql): Promise<boolean> {
  const [settings] = await sql<{ preload: string; superuser: boolean }[]>`
    SELECT current_setting('shared_preload_libraries') AS preload,
           (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser
  `
  if (!settings || !preloadsPgaudit(settings.preload)) return false
  if (!settings.superuser) {
    throw new Error(
      'pgaudit is loaded but the migration role is not a superuser: cannot set pgaudit.log (#754)',
    )
  }
  await sql.unsafe(`
    DO $$
    DECLARE r text;
    BEGIN
      EXECUTE format('ALTER DATABASE %I SET pgaudit.log = %L', current_database(), '${AUDITED_CLASSES}');
      FOR r IN SELECT rolname FROM pg_roles WHERE rolsuper AND rolname <> '${APP_ROLE}' LOOP
        EXECUTE format('ALTER ROLE %I SET pgaudit.log = %L', r, '${AUDITED_CLASSES}');
      END LOOP;
    END $$
  `)
  // A role's own setting wins over the database's.
  await sql.unsafe(`ALTER ROLE ${APP_ROLE} SET pgaudit.log = 'none'`)
  return true
}
