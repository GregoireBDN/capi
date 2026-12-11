import { sql } from 'drizzle-orm'
import { boolean, check, pgTable, text, unique } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'

/**
 * The modules a user switched on or off (ADR 0013, #980): one row per
 * module the user switched (or every module at the migration, for the
 * users who were there: everything on). No row = the module's default
 * (`MODULES` in `@capi/shared/modules`). The database refuses a module on
 * with what it depends on off, and an unknown module (trigger
 * `user_modules_follow_dependencies`, its list `module_registry()`).
 *
 * Read at the edges only (navigation, `@RequiresModule`, the MCP list):
 * never by a service that computes a figure (lint rule, ADR 0013 § 1).
 */
export const userModulesTable = pgTable(
  'user_modules',
  {
    ...coreColumns,
    userId: ownerColumn(),
    module: text('module').notNull(),
    enabled: boolean('enabled').notNull(),
  },
  (t) => [
    unique('user_modules_user_id_module_unique').on(t.userId, t.module),
    check(
      'user_modules_module_format',
      sql`${t.module} ~ '^[a-z][a-z-]{0,39}$'`,
    ),
  ],
)

export type UserModuleRow = typeof userModulesTable.$inferSelect
