import { index, pgEnum, pgTable, text } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'

/**
 * What a connection to the database was (#743, ADR 0011 option A):
 *
 * - `direct`: someone signed in by hand (psql, a database tool);
 * - `dump`: a copy of the database outside the backup job (`pg_dump`);
 * - `deploy`: the migrations and seed of a deploy (`capi-migrate`);
 * - `backup`: the nightly backup (`capi-backup`, infra repo).
 *
 * The API's own connections (`capi_app`) are never recorded.
 */
export const DATABASE_ACCESS_KINDS = [
  'direct',
  'dump',
  'deploy',
  'backup',
] as const
export type DatabaseAccessKind = (typeof DATABASE_ACCESS_KINDS)[number]
export const databaseAccessKindEnum = pgEnum(
  'database_access_kind',
  DATABASE_ACCESS_KINDS,
)

/** The kinds users see in Réglages: the operator's own accesses. */
export const SHOWN_DATABASE_ACCESS_KINDS = [
  'direct',
  'dump',
] as const satisfies readonly DatabaseAccessKind[]

/**
 * The database access log (#743): one row per connection that is not the
 * API's, written by the `record_database_access` login event trigger
 * (Postgres 17, migration `database_access_log`). Never a statement, a value or a client
 * address: only when, which role and what kind. Instance data, not a user's
 * (ADR 0009 § 1): no owner, no row-level security; `capi_app` may only read
 * it, and a row is never changed.
 */
export const databaseAccessesTable = pgTable(
  'database_accesses',
  {
    ...coreColumns,
    kind: databaseAccessKindEnum('kind').notNull(),
    /** The Postgres role that signed in (`session_user`). */
    role: text('role').notNull(),
  },
  (table) => [index('database_accesses_created_at_idx').on(table.createdAt)],
)

export type DatabaseAccessRow = typeof databaseAccessesTable.$inferSelect
