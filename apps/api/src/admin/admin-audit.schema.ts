import { index, pgEnum, pgTable, uuid } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { usersTable } from '#/user/user.schema'

/** What an admin did (#560). */
const ADMIN_ACTIONS = [
  'invite',
  'resend_invitation',
  'cancel_invitation',
  'suspend',
  'reactivate',
  'delete_user',
  'test_email',
  'add_tester',
  'remove_tester',
  'open_testers_report',
  'close_testers_report',
] as const
export type AdminAction = (typeof ADMIN_ACTIONS)[number]
export const adminActionEnum = pgEnum('admin_action', ADMIN_ACTIONS)

/**
 * The admin's journal (#560): who did what to whom, when. Never data: no
 * name, no email, no amount, only ids. Identity table (ADR 0009): outside
 * row-level security, written by the admin routes only. A row is never
 * changed (trigger); `target_user_id` has no foreign key so the line stays
 * after the user is deleted, and the admin's id goes null when they go.
 */
export const adminAuditTable = pgTable(
  'admin_audit',
  {
    ...coreColumns,
    adminId: uuid('admin_id').references(() => usersTable.id, {
      onDelete: 'set null',
    }),
    action: adminActionEnum('action').notNull(),
    targetUserId: uuid('target_user_id'),
  },
  (table) => [index('admin_audit_created_at_idx').on(table.createdAt)],
)
