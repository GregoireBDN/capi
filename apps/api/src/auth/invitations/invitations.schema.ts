import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { usersTable } from '#/user/user.schema'

/**
 * Invitations (#546): the admin invites someone, which creates their user
 * (`status = 'invited'`) and this row. Identity table (ADR 0009): outside
 * row-level security, read before anyone is signed in (by the code's hash).
 *
 * - only the SHA-256 of the code is stored (`code_hash`, unique), never the
 *   code, which travels in the link's fragment only (`/inscription#code=…`);
 * - single use: `used_at` is set by one conditional update, and a used or
 *   revoked invitation can't be used again (checks below);
 * - at most one live invitation per user (partial unique index): resending
 *   revokes the old one in the same transaction;
 * - cancelling deletes the invited user, and the invitation with it;
 * - one made to be shared (#1693) has a first name and no user until its
 *   guest gives their email. Its link proves no address, so the account it
 *   makes starts unverified (`users_shared_link_unverified`, migration).
 */
export const invitationsTable = pgTable(
  'invitations',
  {
    ...coreColumns,
    /**
     * The invited user, `invited` until the code is used. Null while nobody
     * gave an email to a shared link; once there, never another's (trigger).
     */
    userId: uuid('user_id').references(() => usersTable.id, {
      onDelete: 'cascade',
    }),
    /** Set on a link to share (#1693), null on an emailed invitation. */
    firstName: varchar('first_name', { length: 255 }),
    /** A shared link's « tester » (#1523), until there is a user to say it. */
    tester: boolean('tester').notNull().default(false),
    /** The admin who invited them; kept null if that account goes. */
    invitedBy: uuid('invited_by').references(() => usersTable.id, {
      onDelete: 'set null',
    }),
    codeHash: varchar('code_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    index('invitations_user_id_idx').on(t.userId),
    check(
      'invitations_user_or_first_name',
      sql`${t.userId} is not null or ${t.firstName} is not null`,
    ),
    check('invitations_first_name_not_blank', sql`btrim(${t.firstName}) <> ''`),
    check(
      'invitations_used_by_someone',
      sql`${t.usedAt} is null or ${t.userId} is not null`,
    ),
    check(
      'invitations_tester_of_a_shared_link',
      sql`not ${t.tester} or ${t.firstName} is not null`,
    ),
  ],
)
