import { sql } from 'drizzle-orm'
import {
  bigint,
  check,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { encryptedText } from '#/database/schema/encrypted'
import { usersTable } from '#/user/user.schema'

/**
 * A user's authenticator app (TOTP, #566). Identity table (ADR 0009): read
 * before the user is known, outside row-level security, like passkeys.
 *
 * One confirmed secret at most, and one pending (set up, its first code not
 * typed yet): confirming a pending secret removes the confirmed one in the
 * same transaction, so changing apps never leaves the account without its
 * factor. The secret is encrypted at rest (#569) and never sent back once
 * confirmed. `last_used_step` is the last 30-second step whose code was
 * accepted: that code, and every earlier one, is refused afterwards.
 */
export const totpFactorsTable = pgTable(
  'totp_factors',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    secret: encryptedText('totp_factors', 'secret').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    lastUsedStep: bigint('last_used_step', { mode: 'number' }),
  },
  (t) => [
    uniqueIndex('totp_factors_one_confirmed')
      .on(t.userId)
      .where(sql`${t.confirmedAt} is not null`),
    uniqueIndex('totp_factors_one_pending')
      .on(t.userId)
      .where(sql`${t.confirmedAt} is null`),
    // A pending secret was never used to sign in.
    check(
      'totp_factors_used_once_confirmed',
      sql`${t.lastUsedStep} is null or (${t.confirmedAt} is not null and ${t.lastUsedStep} >= 0)`,
    ),
  ],
)

/**
 * Recovery codes (#566): ten per batch, shown once, stored as SHA-256
 * hashes, each good for one sign-in. A new batch replaces the old one
 * (deleted). A used code stays used (trigger).
 */
export const recoveryCodesTable = pgTable(
  'recovery_codes',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    codeHash: varchar('code_hash', { length: 64 }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('recovery_codes_user_code_unique').on(t.userId, t.codeHash),
    check(
      'recovery_codes_code_hash_hex',
      sql`${t.codeHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
)

/**
 * A sign-in code sent by email (#566), the second step every account has:
 * six digits, ten minutes, single use, and only the latest one works (a new
 * code spends the pending ones). Stored as an HMAC keyed by the server, so
 * a copy of the table can't be brute-forced back to a code.
 */
export const emailSignInCodesTable = pgTable(
  'email_sign_in_codes',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    codeHash: varchar('code_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (t) => [
    index('email_sign_in_codes_user_idx').on(t.userId, t.createdAt),
    check(
      'email_sign_in_codes_code_hash_hex',
      sql`${t.codeHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check('email_sign_in_codes_expiry', sql`${t.expiresAt} > ${t.createdAt}`),
  ],
)

export type TotpFactor = typeof totpFactorsTable.$inferSelect
export type RecoveryCode = typeof recoveryCodesTable.$inferSelect
