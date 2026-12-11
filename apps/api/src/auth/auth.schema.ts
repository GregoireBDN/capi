import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { coreColumns } from '#/database/schema/core.schema'
import { usersTable } from '#/user/user.schema'

export const passwordResetTokensTable = pgTable('password_reset_tokens', {
  ...coreColumns,
  userId: uuid('user_id')
    .notNull()
    .references(() => usersTable.id, { onDelete: 'cascade' }),
  tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
})

export const emailVerificationTokensTable = pgTable(
  'email_verification_tokens',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
)

/**
 * Why a refresh token was revoked (#292), so a session's end can be told
 * apart: `rotated` (renewed, its successor has `parent_id` = this row),
 * `superseded` (a successor nobody used, dropped when its sibling was
 * renewed), `reuse` (the family was burned by reuse detection), `lifetime`
 * (absolute lifetime reached), `logout`, `signed_out` (ended from the sessions
 * list), `password` (password reset or change) and `suspended` (the admin
 * suspended the account, #560) and `incident` (every session ended by the
 * incident runbook, #570). Null before #292.
 */
export const REFRESH_TOKEN_REVOKE_REASONS = [
  'rotated',
  'superseded',
  'reuse',
  'lifetime',
  'logout',
  'signed_out',
  'password',
  'suspended',
  'incident',
] as const
export type RefreshTokenRevokeReason =
  (typeof REFRESH_TOKEN_REVOKE_REASONS)[number]

/**
 * Rotating refresh tokens. Each row is one refresh token in a session:
 * - only the SHA-256 `tokenHash` is stored, never the token itself
 * - `familyId` groups every token descending from a single login. Each refresh
 *   rotates the token (old one revoked, new one issued in the same family,
 *   `parentId` pointing at the old one).
 * - presenting an already-revoked token is treated as theft: the whole family
 *   is revoked (reuse detection), except a token rotated less than
 *   `SESSION_REFRESH_REUSE_GRACE_MS` ago whose successors were never used
 *   (a lost response, #292).
 * - `revokedAt` supports both rotation and explicit logout revocation;
 *   `revokedReason` says which.
 */
export const refreshTokensTable = pgTable(
  'refresh_tokens',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    /**
     * When the user last proved who they are (password or passkey) in this
     * family; copied on every rotation and put in the access JWT as `auth_time`
     * for routes that need a fresh session. Null for sessions older than #100.
     */
    authenticatedAt: timestamp('authenticated_at', { withTimezone: true }),
    /**
     * How the family started (`SessionSignInMethod`), copied on every rotation
     * for the sessions list (#217). Null for sessions older than #217.
     */
    signInMethod: varchar('sign_in_method', { length: 16 }).$type<
      | 'password'
      | 'passkey'
      | 'sign_up'
      | 'demo'
      | 'google'
      | 'apple'
      | 'microsoft'
    >(),
    /**
     * Coarse device of the sign-in ("Safari · iPhone", `describeDevice`), copied
     * on every rotation; never the raw User-Agent. Null when unknown.
     */
    device: varchar('device', { length: 64 }),
    /** The token this one was rotated from; null for a sign-in's first token. */
    parentId: uuid('parent_id'),
    revokedReason: varchar('revoked_reason', {
      length: 16,
    }).$type<RefreshTokenRevokeReason>(),
    /**
     * The user's data key for this session (ADR 0011 B1, #745), wrapped by a
     * secret only the session's cookie holds, with its salt
     * (`<salt>.uk:v1:…`). Copied on every rotation; the database drops it
     * when the token is revoked (`refresh_tokens_drop_session_key`). Null
     * when the session could not open the key.
     */
    sessionKey: text('session_key'),
    /**
     * Until when this session's document vault is open (#789): set by an
     * unlock after a fresh authentication, pushed back by each use, copied
     * on rotation; the database clears it when the token is revoked.
     */
    vaultOpenUntil: timestamp('vault_open_until', { withTimezone: true }),
  },
  (table) => [
    index('refresh_tokens_parent_id_idx').on(table.parentId),
    // JwtGuard reads whether an access JWT's session (`sid`) has ended on
    // every request (#829).
    index('refresh_tokens_family_id_idx').on(table.familyId),
    // Never a key in clear, and none left on a revoked token.
    check(
      'refresh_tokens_session_key_wrapped',
      sql`${table.sessionKey} is null or (${table.revokedAt} is null and ${table.sessionKey} like '%.uk:v1:%')`,
    ),
    // #789: a vault is open on a live session only.
    check(
      'refresh_tokens_vault_open_live',
      sql`${table.vaultOpenUntil} is null or ${table.revokedAt} is null`,
    ),
  ],
)

export type PasswordResetToken = typeof passwordResetTokensTable.$inferSelect
export type EmailVerificationToken =
  typeof emailVerificationTokensTable.$inferSelect
export type RefreshToken = typeof refreshTokensTable.$inferSelect

/**
 * Whether this instance ever had an account (#547): written by the database
 * when the first user is inserted (`users_claim_instance`), kept when every
 * user is deleted. Open sign-up needs it empty, so deleting the last account
 * never reopens sign-up to whoever comes next (the database refuses a first
 * user again: `users_sign_up_stays_closed`). Identity table (ADR 0009): no
 * owner, outside row-level security. No unique key on purpose: two first
 * inserts racing may both write a row, which says the same thing, and none
 * waits on the other. Only the server's operator reopens sign-up, by
 * emptying it (docs/domain/several-users.md).
 */
export const instanceClaimTable = pgTable('instance_claim', {
  ...coreColumns,
})

/**
 * Password sign-in attempts per email address (#565), the known and the
 * unknown alike so the counter says nothing about which addresses have an
 * account. Only a keyed SHA-256 of the address is kept (`email_key`, an HMAC
 * with the server's secret), never the address. `attempts` counts the
 * password attempts since the last success (a success deletes the row);
 * from the 5th one the next attempt waits until `blocked_until`, longer each
 * time, then 15 minutes per attempt from the 10th (`sign-in-lockout.ts`).
 * A row untouched for 24 hours starts again from 1. Passkeys never read it.
 * Identity table (ADR 0009): no owner, outside row-level security.
 */
export const passwordSignInAttemptsTable = pgTable(
  'password_sign_in_attempts',
  {
    ...coreColumns,
    emailKey: varchar('email_key', { length: 64 }).notNull().unique(),
    attempts: integer('attempts').notNull(),
    lastAttemptAt: timestamp('last_attempt_at', {
      withTimezone: true,
    }).notNull(),
    blockedUntil: timestamp('blocked_until', { withTimezone: true }),
  },
  (table) => [
    index('password_sign_in_attempts_last_attempt_at_idx').on(
      table.lastAttemptAt,
    ),
    // A row exists only for an attempt.
    check('password_sign_in_attempts_counted', sql`${table.attempts} > 0`),
    // Never the address itself: a lowercase hex SHA-256 only.
    check(
      'password_sign_in_attempts_email_key_hashed',
      sql`${table.emailKey} ~ '^[0-9a-f]{64}$'`,
    ),
    // A wait starts at an attempt and runs forward from it.
    check(
      'password_sign_in_attempts_block_after_attempt',
      sql`${table.blockedUntil} IS NULL OR ${table.blockedUntil} > ${table.lastAttemptAt}`,
    ),
  ],
)

export type PasswordSignInAttempts =
  typeof passwordSignInAttemptsTable.$inferSelect
