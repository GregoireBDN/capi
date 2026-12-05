import type { DatabaseService } from '#/database/database.service'
import { type AdminAction, adminAuditTable } from './admin-audit.schema'
import { recordSecuritySignal } from '#/monitoring/security-signals'

/**
 * Writes one line of the admin's journal (#560): who, what, to whom. Ids
 * only, never a name, an email or anything the user owns.
 */
export async function recordAdminAction(
  database: Pick<DatabaseService, 'db'>,
  adminId: string,
  action: AdminAction,
  targetUserId: string | null = null,
): Promise<void> {
  recordSecuritySignal('admin_action')
  await database.db
    .insert(adminAuditTable)
    .values({ adminId, action, targetUserId })
}
