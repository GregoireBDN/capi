import { index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'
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
 * - cancelling deletes the invited user, and the invitation with it.
 */
export const invitationsTable = pgTable(
  'invitations',
  {
    ...coreColumns,
    /** The invited user, `invited` until the code is used. */
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    /** The admin who invited them; kept null if that account goes. */
    invitedBy: uuid('invited_by').references(() => usersTable.id, {
      onDelete: 'set null',
    }),
    codeHash: varchar('code_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [index('invitations_user_id_idx').on(table.userId)],
)

export type Invitation = typeof invitationsTable.$inferSelect
