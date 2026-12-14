import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { usersTable } from '#/user/user.schema'

/**
 * `read`: GET routes only. `write`: also the mutating routes that explicitly
 * allow tokens (`@TokenAccess('write')`); it includes `read`. `capture`
 * (#1017): the phone's capture key, `POST /api/capture` only, reads nothing.
 */
export const ACCESS_TOKEN_SCOPES = ['read', 'write', 'capture'] as const
export type AccessTokenScope = (typeof ACCESS_TOKEN_SCOPES)[number]

/** What an assistant connected over OAuth may ask for: never a capture key. */
export const OAUTH_SCOPES = [
  'read',
  'write',
] as const satisfies readonly AccessTokenScope[]

export const accessTokenScopeEnum = pgEnum(
  'access_token_scope',
  ACCESS_TOKEN_SCOPES,
)

/**
 * Personal access tokens, used by scripts and the MCP server instead of the
 * owner's session cookies. Only the SHA-256 `tokenHash` is stored; the token
 * itself is shown once at creation. `tokenPrefix` (the first characters) lets
 * the owner recognise a token in the list.
 */
export const personalAccessTokensTable = pgTable(
  'personal_access_tokens',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    tokenPrefix: varchar('token_prefix', { length: 16 }).notNull(),
    scope: accessTokenScopeEnum('scope').notNull(),
    /** Null = never expires. */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    /**
     * The user's data key wrapped by the token itself (#748, `wrapForToken`):
     * the token reads their labels and notes. Dropped by the database when
     * the token is revoked (`personal_access_tokens_drop_data_key`). Null for
     * a token made before #748 or by a user without a data key.
     */
    dataKey: text('data_key'),
    /**
     * The « Capi » Skill version the assistant last reported on this access
     * (#1057, `2026-12-13.1a2b3c4`): « Menu › Assistants » says whether it is
     * current. Never anything else about the assistant.
     */
    skillVersion: varchar('skill_version', { length: 18 }),
  },
  (table) => [
    // A Skill version is the day it changed and a short hash (#1057).
    check(
      'personal_access_tokens_skill_version_format',
      sql`${table.skillVersion} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9a-f]{7}$'`,
    ),
    check(
      'personal_access_tokens_data_key_wrapped',
      sql`${table.dataKey} is null or (${table.revokedAt} is null and ${table.dataKey} like '%.uk:v1:%')`,
    ),
  ],
)

/**
 * One row per API call made with a token: method, route pattern (never the
 * concrete URL or query string, which could carry search text) and status.
 * No amounts, labels or bodies. Pruned after `ACCESS_TOKEN_AUDIT_RETENTION_DAYS`.
 */
export const accessTokenAuditTable = pgTable(
  'access_token_audit',
  {
    ...coreColumns,
    tokenId: uuid('token_id')
      .notNull()
      .references(() => personalAccessTokensTable.id, { onDelete: 'cascade' }),
    method: varchar('method', { length: 10 }).notNull(),
    route: varchar('route', { length: 255 }).notNull(),
    statusCode: integer('status_code').notNull(),
  },
  (table) => [index('access_token_audit_created_at_idx').on(table.createdAt)],
)

export type PersonalAccessToken = typeof personalAccessTokensTable.$inferSelect
export type AccessTokenAuditEntry = typeof accessTokenAuditTable.$inferSelect
