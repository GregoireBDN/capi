import '#/load-env'
import { resolve } from 'node:path'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { env } from '#/config/env'
import { DEPLOY_APPLICATION_NAME, ensureAppRole } from './app-role'
import { ensureAudit } from './audit'
import { encryptionSweep } from './encryption-sweep'

/**
 * Applies the pending Drizzle migrations (`apps/api/drizzle/`) with Drizzle's
 * runtime migrator, so production doesn't need `drizzle-kit` (a dev
 * dependency, absent from the API image). Same journal and history table as
 * `pnpm db:migrate`, so both can be used on the same database.
 *
 * - production image: `node dist/database/migrate.js` (the image ships the
 *   `drizzle/` folder next to `dist/`);
 * - from a checkout: `pnpm --filter @capi/api exec tsx src/database/migrate.ts`.
 *
 * Then encrypts what is still in clear or under an old key in the encrypted
 * columns (#569, `encryption-sweep.ts`), and creates or updates the API's
 * role `capi_app` and its grants (`app-role.ts`), and turns pgaudit on for
 * direct sessions where the server loads it (`audit.ts`, #754), as the owner role
 * (`MIGRATION_DATABASE_URL`, else `DATABASE_URL`).
 *
 * Idempotent: already applied migrations are skipped. Prints no data, only
 * the counts a migration reports.
 */

/** `drizzle/` from both `src/database/` (tsx) and `dist/database/` (compiled). */
export const MIGRATIONS_FOLDER = resolve(__dirname, '../../drizzle')

/** Prefix of the NOTICEs a migration raises to be printed. */
const MIGRATION_NOTICE_PREFIX = 'finances: '

async function main() {
  // One connection. Silence the NOTICEs Postgres sends for `IF NOT EXISTS`;
  // print only the ones a migration raises for the owner (`finances: …`,
  // counts and never data, e.g. the rows #368 put in review).
  const client = postgres(env.MIGRATION_DATABASE_URL ?? env.DATABASE_URL, {
    max: 1,
    // Filed as `deploy` in the database access log (#743).
    connection: { application_name: DEPLOY_APPLICATION_NAME },
    onnotice: (notice) => {
      if (notice.message?.startsWith(MIGRATION_NOTICE_PREFIX)) {
        console.log(notice.message.slice(MIGRATION_NOTICE_PREFIX.length))
      }
    },
  })
  try {
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER })
    // Columns encrypted at rest (#569): clear or old-key values re-encrypted.
    const encrypted = await encryptionSweep(client)
    if (encrypted > 0) console.log(`${encrypted} value(s) encrypted (#569).`)
    // The API's role, granted on what the migrations created (#557).
    await ensureAppRole(client, env.APP_DB_PASSWORD)
    // pgaudit on direct sessions, off for the API, where the image has it (#754).
    if (await ensureAudit(client)) console.log('Audit log on (#754).')
    console.log('Migrations applied.')
  } finally {
    await client.end()
  }
}

main().catch((err: unknown) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
