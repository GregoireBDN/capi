import { and, eq, type SQL, sql } from 'drizzle-orm'
import {
  MODULES,
  moduleOfNotificationKind,
  type ModuleId,
} from '@capi/shared/modules'
import type { DatabaseTransaction } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'
import { userModulesTable } from '#/database/schema/user-modules.schema'

type Db = Pick<DatabaseTransaction, 'select'>

/**
 * Whether `owner` has `module` on: their switch, else the module's default
 * (ADR 0013 § 3). An admin account has no modules (#704). Read at the
 * edges only (`@RequiresModule`), never to compute a figure.
 */
export async function moduleIsOn(
  db: Db,
  owner: string | SQL,
  module: ModuleId,
): Promise<boolean> {
  const [row] = await db
    .select({ role: usersTable.role, enabled: userModulesTable.enabled })
    .from(usersTable)
    .leftJoin(
      userModulesTable,
      and(
        eq(userModulesTable.userId, usersTable.id),
        eq(userModulesTable.module, module),
      ),
    )
    .where(eq(usersTable.id, owner))
  if (!row || row.role === 'admin') return false
  return row.enabled ?? MODULES[module].defaultOn
}

/**
 * Whether a notification of `kind` may reach the owner of the transaction
 * (`app.user_id`): a kind of a module they switched off never does (ADR
 * 0013 § 5, #982); a core kind always may. Read by
 * `NotificationsService.notify`, an edge: what it sends, never a figure.
 */
export async function notificationKindIsOn(
  db: Db,
  kind: string,
): Promise<boolean> {
  const module = moduleOfNotificationKind(kind)
  if (!module) return true
  return moduleIsOn(db, sql`current_setting('app.user_id', true)::uuid`, module)
}

/**
 * Every module on for the user of the transaction (`app.user_id`): the
 * demo users and the specs' users, who show every page, like the users
 * already there at the migration (ADR 0013 § 3).
 */
export async function switchEveryModuleOn(db: {
  execute(query: SQL): PromiseLike<unknown>
}): Promise<void> {
  await db.execute(sql`
    insert into user_modules (module, enabled)
    select module, true from module_registry()
    on conflict (user_id, module) do update set enabled = true`)
}
