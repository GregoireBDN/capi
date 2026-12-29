import { Injectable, NotFoundException } from '@nestjs/common'
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import {
  MODULE_IDS,
  MODULES,
  chooseModules,
  moduleStates,
  switchModule,
  type ModuleId,
  type ModuleStates,
} from '@capi/shared/modules'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import type { ModulesDto, SwitchedModulesDto } from './modules.dto'
import { userModulesTable } from '#/database/schema/user-modules.schema'

/** The MCP tool that reads what the testers sent. */
const TESTERS_REPORT_TOOL = 'testers_report'

/**
 * The signed-in user's modules (ADR 0013, #980). Switching one hides or
 * shows it, never moves a row or a figure. Runs in the request's owner
 * scope: row-level security keeps it to the user's own switches.
 */
@Injectable()
export class ModulesService {
  constructor(private readonly database: DatabaseService) {}

  async list(owner: string): Promise<ModulesDto> {
    const states = await this.states(owner)
    return {
      modules: states ? toList(states) : [],
      mcpToolsOff: await this.toolsOff(owner, states),
      mcpOff: !states?.assistant,
    }
  }

  /**
   * Switches `id` on or off, with what it depends on (on) or what depends
   * on it (off), in one transaction: the database checks the result
   * (`user_modules_follow_dependencies`).
   */
  async switch(
    owner: string,
    id: ModuleId,
    enabled: boolean,
  ): Promise<SwitchedModulesDto> {
    const before = await this.states(owner)
    if (!before) throw new NotFoundException()
    return this.save(owner, before, switchModule(before, id, enabled))
  }

  /**
   * Switches on exactly `chosen` and what they depend on, every other
   * module off (the welcome screen, #985), in one statement.
   */
  async choose(
    owner: string,
    chosen: readonly ModuleId[],
  ): Promise<SwitchedModulesDto> {
    const before = await this.states(owner)
    if (!before) throw new NotFoundException()
    return this.save(owner, before, chooseModules(chosen))
  }

  /** Writes the modules whose state moves from `before` to `after`. */
  private async save(
    owner: string,
    before: ModuleStates,
    after: ModuleStates,
  ): Promise<SwitchedModulesDto> {
    const changed = MODULE_IDS.filter(
      (module) => before[module] !== after[module],
    )
    if (changed.length > 0) {
      await this.database.db
        .insert(userModulesTable)
        .values(changed.map((module) => ({ module, enabled: after[module] })))
        .onConflictDoUpdate({
          target: [userModulesTable.userId, userModulesTable.module],
          set: { enabled: sql`excluded.enabled` },
        })
    }
    return {
      modules: toList(after),
      mcpToolsOff: await this.toolsOff(owner, after),
      mcpOff: !after.assistant,
      changed,
    }
  }

  /**
   * The MCP tools of the modules that are off (#982): every module's for an
   * admin account, which has none. The testers' report (#1701) is listed for
   * the one account the admin opened it to.
   */
  private async toolsOff(
    owner: string,
    states: ModuleStates | null,
  ): Promise<string[]> {
    const off = MODULE_IDS.filter((id) => !states?.[id]).flatMap(
      (id) => MODULES[id].mcpTools,
    )
    const [reader] = await this.database.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(eq(usersTable.id, owner), isNotNull(usersTable.readsTestersSince)),
      )
    return reader ? off : [...off, TESTERS_REPORT_TOOL]
  }

  /** Every module's state, or nothing for an admin account (#704). */
  private async states(owner: string): Promise<ModuleStates | null> {
    const db = this.database.db
    const [user] = await db
      .select({ role: usersTable.role })
      .from(usersTable)
      .where(eq(usersTable.id, owner))
    if (!user || user.role === 'admin') return null
    const rows = await db
      .select({
        module: userModulesTable.module,
        enabled: userModulesTable.enabled,
      })
      .from(userModulesTable)
    return moduleStates(
      Object.fromEntries(rows.map((row) => [row.module, row.enabled])),
    )
  }
}

function toList(states: ModuleStates) {
  return MODULE_IDS.map((id) => ({ id, enabled: states[id] }))
}
