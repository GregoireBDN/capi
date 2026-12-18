import { and, eq, type SQL, sql } from 'drizzle-orm'
import {
  MODULE_IDS,
  MODULES,
  moduleOfAccountType,
  moduleOfNotificationKind,
  moduleStates,
  type ModuleId,
  type ModuleStates,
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
  return !module || ownModuleIsOn(db, module)
}

/**
 * Whether the owner of the transaction (`app.user_id`) has `module` on: an
 * edge that stops a module's per-user job (ADR 0013 § 5, #983).
 */
export function ownModuleIsOn(db: Db, module: ModuleId): Promise<boolean> {
  return moduleIsOn(db, sql`current_setting('app.user_id', true)::uuid`, module)
}

/**
 * Every module's state for the owner of the transaction (`app.user_id`), in
 * one read: an edge that leaves out what a switched-off module lists (« À
 * faire », #984). An admin account has none on.
 */
export async function ownModuleStates(db: Db): Promise<ModuleStates> {
  const owner = sql`current_setting('app.user_id', true)::uuid`
  const rows = await db
    .select({
      role: usersTable.role,
      module: userModulesTable.module,
      enabled: userModulesTable.enabled,
    })
    .from(usersTable)
    .leftJoin(userModulesTable, eq(userModulesTable.userId, usersTable.id))
    .where(eq(usersTable.id, owner))
  if (rows.length === 0 || rows[0].role === 'admin') {
    return moduleStates(Object.fromEntries(MODULE_IDS.map((id) => [id, false])))
  }
  return moduleStates(
    Object.fromEntries(
      rows.flatMap((row) =>
        row.module === null || row.enabled === null
          ? []
          : [[row.module, row.enabled]],
      ),
    ),
  )
}

/**
 * Whether the owner of the transaction may open an account of `type`: a
 * kind of a module they switched off is not offered (#983). An edge: its
 * accounts already there keep counting.
 */
export async function accountTypeIsOn(db: Db, type: string): Promise<boolean> {
  const module = moduleOfAccountType(type)
  return !module || ownModuleIsOn(db, module)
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
