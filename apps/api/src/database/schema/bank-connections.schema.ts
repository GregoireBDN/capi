import { sql } from 'drizzle-orm'
import {
  char,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { accountsTable } from '#/accounts/accounts.schema'
import { coreColumns } from '#/database/schema/core.schema'
import {
  BANK_CONNECTION_STATES,
  CONNECTED_ACCOUNT_KINDS,
} from '#/database/schema/domain-enums'
import { encryptedText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'

export const bankConnectionStateEnum = pgEnum(
  'bank_connection_state',
  BANK_CONNECTION_STATES,
)
export const connectedAccountKindEnum = pgEnum(
  'connected_account_kind',
  CONNECTED_ACCOUNT_KINDS,
)

/**
 * A consent to read bank accounts through a provider (ADR 0014, #1312).
 * Renewing it keeps the row, so its accounts keep feeding theirs. Never a
 * bank password: the user signs in on the bank's page.
 */
export const bankConnectionsTable = pgTable(
  'bank_connections',
  {
    ...coreColumns,
    userId: ownerColumn(),
    /** The connector's id: any adapter's, so a new one needs no migration. */
    provider: varchar('provider', { length: 32 }).notNull(),
    bankName: varchar('bank_name', { length: 200 }).notNull(),
    bankCountry: char('bank_country', { length: 2 }).notNull(),
    state: bankConnectionStateEnum('state').notNull().default('pending'),
    /** The provider's reference of the consent: a secret. */
    consentRef: encryptedText('bank_connections', 'consent_ref'),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    /**
     * SHA-256 of the random `state` sent to the bank, while an answer is
     * awaited (a first consent or a renewal): used once, for an hour.
     */
    requestHash: char('request_hash', { length: 64 }),
    requestExpiresAt: timestamp('request_expires_at', { withTimezone: true }),
  },
  (t) => [
    unique('bank_connections_request_unique').on(t.userId, t.requestHash),
    check(
      'bank_connections_provider_id',
      sql`${t.provider} ~ '^[a-z][a-z0-9_]*$'`,
    ),
    check('bank_connections_country', sql`${t.bankCountry} ~ '^[A-Z]{2}$'`),
    // A consent is there, with its end, once given and only then.
    check(
      'bank_connections_consent_iff_given',
      sql`(${t.state}::text = 'pending') = (${t.consentRef} IS NULL) AND (${t.consentRef} IS NULL) = (${t.validUntil} IS NULL)`,
    ),
    check(
      'bank_connections_consent_ref_encrypted',
      sql`${t.consentRef} IS NULL OR ${t.consentRef} LIKE 'enc:v1:%'`,
    ),
    // An answer awaited is a hash with its end; a pending row awaits one.
    check(
      'bank_connections_request',
      sql`(${t.requestHash} IS NULL) = (${t.requestExpiresAt} IS NULL) AND (${t.requestHash} IS NULL OR ${t.requestHash} ~ '^[0-9a-f]{64}$') AND (${t.state}::text <> 'pending' OR ${t.requestHash} IS NOT NULL)`,
    ),
  ],
)

/**
 * A bank account a consent opens, and the Capi account it feeds. Moving a
 * feed to another connection touches nothing of the account's transactions:
 * they never name the connection they came from.
 */
export const bankConnectionAccountsTable = pgTable(
  'bank_connection_accounts',
  {
    ...coreColumns,
    userId: ownerColumn(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => bankConnectionsTable.id, { onDelete: 'cascade' }),
    /** The provider's reference, good under this consent only: a secret. */
    accountRef: encryptedText(
      'bank_connection_accounts',
      'account_ref',
    ).notNull(),
    /** The provider's reference across consents, when it has one: a secret. */
    stableRef: encryptedText('bank_connection_accounts', 'stable_ref'),
    kind: connectedAccountKindEnum('kind').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    /** The Capi account it feeds; null: read by nothing. */
    accountId: uuid('account_id').references(() => accountsTable.id, {
      onDelete: 'set null',
    }),
    /** The last whole day read into that account (#1313). */
    lastReadOn: date('last_read_on', { mode: 'string' }),
  },
  (t) => [
    index().on(t.connectionId),
    // One feed per account, whatever the connection or the provider.
    unique('bank_connection_accounts_one_feed').on(t.userId, t.accountId),
    check(
      'bank_connection_accounts_account_ref_encrypted',
      sql`${t.accountRef} LIKE 'enc:v1:%'`,
    ),
    check(
      'bank_connection_accounts_stable_ref_encrypted',
      sql`${t.stableRef} IS NULL OR ${t.stableRef} LIKE 'enc:v1:%'`,
    ),
    // Capi counts in euros only.
    check(
      'bank_connection_accounts_feed_eur',
      sql`${t.accountId} IS NULL OR ${t.currency} = 'EUR'`,
    ),
    check(
      'bank_connection_accounts_last_read_of_feed',
      sql`${t.lastReadOn} IS NULL OR ${t.accountId} IS NOT NULL`,
    ),
  ],
)
