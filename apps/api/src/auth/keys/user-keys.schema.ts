import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { usersTable } from '#/user/user.schema'

/**
 * Each user's keys (ADR 0011 B1, #745): the public half of their X25519 key
 * pair in clear, the private half wrapped by their data key, and when they
 * proved they kept their recovery key. The data key itself is never here,
 * only wrapped (`user_key_wrappers`, `refresh_tokens.session_key`).
 * Identity table (ADR 0009): read at sign-in, before a user is known.
 */
export const userKeysTable = pgTable(
  'user_keys',
  {
    ...coreColumns,
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    /** X25519, raw 32 bytes in base64url. */
    publicKey: varchar('public_key', { length: 64 }).notNull(),
    /** PKCS#8 private key wrapped by the data key (`uk:v1:`). */
    wrappedPrivateKey: text('wrapped_private_key').notNull(),
    /**
     * When the user typed their current recovery key back (#745): until
     * then the app keeps asking them to keep it.
     */
    recoveryConfirmedAt: timestamp('recovery_confirmed_at', {
      withTimezone: true,
    }),
    /**
     * When every label, note and name of the user was re-encrypted under
     * their key (#746, `database/text-sweep.ts`): from then on the database
     * refuses clear text in those columns (`refuse_clear_user_text`).
     */
    textEncryptedAt: timestamp('text_encrypted_at', { withTimezone: true }),
    /**
     * When a job last sealed a text to the user's public key (#749, set by
     * the database, `refuse_clear_user_text`, to the millisecond): their
     * next request that holds the key makes it `ut:v1:` and clears this.
     */
    sealedTextAt: timestamp('sealed_text_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'user_keys_private_key_wrapped',
      sql`${table.wrappedPrivateKey} like 'uk:v1:%'`,
    ),
  ],
)

export const USER_KEY_WRAPPER_KINDS = [
  'password',
  'passkey',
  'recovery',
] as const
export type UserKeyWrapperKind = (typeof USER_KEY_WRAPPER_KINDS)[number]

export const userKeyWrapperKindEnum = pgEnum(
  'user_key_wrapper_kind',
  USER_KEY_WRAPPER_KINDS,
)

/**
 * One wrapped copy of a user's data key per way of opening it: their
 * password, each passkey that gives a PRF output, their recovery key. At
 * most one password and one recovery wrapper per user; a passkey's goes
 * with it when it is revoked.
 */
export const userKeyWrappersTable = pgTable(
  'user_key_wrappers',
  {
    ...coreColumns,
    userId: uuid('user_id').notNull(),
    kind: userKeyWrapperKindEnum('kind').notNull(),
    /** The passkey (row id) whose PRF output opens it; only for `passkey`. */
    passkeyId: uuid('passkey_id'),
    /** Random, base64url. */
    salt: varchar('salt', { length: 64 }).notNull(),
    /** How the wrapping key is derived (`PASSWORD_KDF`, `hkdf-sha256`). */
    kdf: varchar('kdf', { length: 64 }).notNull(),
    /** The data key, wrapped (`uk:v1:`). */
    wrappedKey: text('wrapped_key').notNull(),
  },
  (table) => [
    // A wrapper belongs to a user who has keys; gone with them.
    foreignKey({
      name: 'user_key_wrappers_user_keys_fk',
      columns: [table.userId],
      foreignColumns: [userKeysTable.userId],
    }).onDelete('cascade'),
    // A passkey's wrapper is that user's passkey, and goes with it.
    foreignKey({
      name: 'user_key_wrappers_passkey_fk',
      columns: [table.passkeyId, table.userId],
      foreignColumns: [
        webauthnCredentialsTable.id,
        webauthnCredentialsTable.userId,
      ],
    }).onDelete('cascade'),
    // One password and one recovery wrapper per user, one per passkey.
    uniqueIndex('user_key_wrappers_one_per_kind')
      .on(table.userId, table.kind)
      .where(sql`${table.kind} <> 'passkey'`),
    uniqueIndex('user_key_wrappers_one_per_passkey').on(table.passkeyId),
    // A passkey wrapper names its passkey; the others name none.
    check(
      'user_key_wrappers_passkey_named',
      sql`(${table.kind} = 'passkey') = (${table.passkeyId} is not null)`,
    ),
    // Never a key in clear.
    check('user_key_wrappers_wrapped', sql`${table.wrappedKey} like 'uk:v1:%'`),
  ],
)

export type UserKeys = typeof userKeysTable.$inferSelect
export type UserKeyWrapper = typeof userKeyWrappersTable.$inferSelect
