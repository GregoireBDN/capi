import { pgTable, timestamp, unique, uuid, varchar } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { check } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { usersTable } from '#/user/user.schema'

/**
 * The OpenID Connect providers Capi can sign in with (#896, #897); each is
 * on only when its env is set (`providers.ts`).
 */
export const OIDC_PROVIDERS = ['google', 'apple', 'microsoft'] as const
export type OidcProvider = (typeof OIDC_PROVIDERS)[number]

/**
 * An outside account linked to a Capi account (#896, ADR 0012): the
 * provider and a keyed hash of its `sub`, never the `sub`, the email or a
 * token. An identity table (read before a user is known, like passkeys): no
 * row-level security, the services filter by user.
 */
export const userIdentitiesTable = pgTable(
  'user_identities',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 16 })
      .$type<OidcProvider>()
      .notNull(),
    /** HMAC-SHA256 of `<provider>:<sub>` under a key derived from `JWT_SECRET`. */
    subjectKey: varchar('subject_key', { length: 64 }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [
    // One outside account opens one Capi account.
    unique('user_identities_provider_subject_unique').on(
      table.provider,
      table.subjectKey,
    ),
    // One link per provider and account.
    unique('user_identities_user_provider_unique').on(
      table.userId,
      table.provider,
    ),
    check(
      'user_identities_provider_known',
      sql`${table.provider} in ('google', 'apple', 'microsoft')`,
    ),
    // A keyed hash, never the provider's id in clear.
    check(
      'user_identities_subject_hashed',
      sql`${table.subjectKey} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
)

export type UserIdentity = typeof userIdentitiesTable.$inferSelect
