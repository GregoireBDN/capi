import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NotFoundException } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  dependenciesOf,
  dependentsOf,
  MODULE_IDS,
  MODULES,
  moduleOfAccountType,
  moduleStates,
  switchModule,
} from '@capi/shared/modules'
import type { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  ACCOUNT_TYPES,
  INVESTMENT_ACCOUNT_TYPES,
} from '#/database/schema/domain-enums'
import { TODO_KINDS } from '#/dashboard/todos/todos'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import {
  accountTypeIsOn,
  moduleIsOn,
  ownModuleIsOn,
  switchEveryModuleOn,
} from '#/database/request-scope/module-switches'
import { ModulesService } from './modules.service'
import { userModulesTable } from '#/database/schema/user-modules.schema'

/**
 * The modules' registry and switches (ADR 0013, #980) against the test
 * database: every test runs in a transaction that is rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

describe('the module registry (@capi/shared/modules)', () => {
  it('never has a module on by default under one off by default', () => {
    for (const id of MODULE_IDS) {
      if (!MODULES[id].defaultOn) continue
      for (const parent of dependenciesOf(id)) {
        expect(MODULES[parent].defaultOn, `${id} → ${parent}`).toBe(true)
      }
    }
  })

  it('has no dependency cycle and names known modules only', () => {
    for (const id of MODULE_IDS) {
      expect(dependenciesOf(id)).not.toContain(id)
      for (const parent of MODULES[id].dependsOn) {
        expect(MODULE_IDS).toContain(parent)
      }
    }
  })

  it('switches on what a module depends on, off what depends on it', () => {
    const off = moduleStates(
      Object.fromEntries(MODULE_IDS.map((id) => [id, false])),
    )
    const on = switchModule(off, 'shared-budget', true)
    expect(on['shared-budget']).toBe(true)
    expect(on['shared-expenses']).toBe(true)
    expect(on.envelopes).toBe(false)
    const back = switchModule(on, 'shared-expenses', false)
    expect(back['shared-budget']).toBe(false)
    expect(back['shared-expenses']).toBe(false)
    expect(dependentsOf('shared-expenses')).toEqual(['shared-budget', 'fuel'])
  })

  it('lists each page, card, notification kind and tool once', () => {
    for (const key of [
      'pages',
      'dashboardCards',
      'notificationKinds',
      'mcpTools',
      'accountTypes',
      'todoKinds',
    ] as const) {
      const all = MODULE_IDS.flatMap((id) => MODULES[id][key])
      expect(new Set(all).size, key).toBe(all.length)
    }
  })

  it('names only kinds of « À faire » that exist (#984)', () => {
    for (const id of MODULE_IDS) {
      for (const kind of MODULES[id].todoKinds) {
        expect(TODO_KINDS, `${id} ${kind}`).toContain(kind)
      }
    }
  })

  it('gives every investment kind of account a module, and only those (#983)', () => {
    for (const type of ACCOUNT_TYPES) {
      const module = moduleOfAccountType(type)
      if ((INVESTMENT_ACCOUNT_TYPES as readonly string[]).includes(type)) {
        expect(module, type).toBeDefined()
      } else {
        expect(module, type).toBeUndefined()
      }
    }
  })

  it('names only tools the MCP server has (#982)', () => {
    const folder = join(__dirname, '../../../mcp/src/tools')
    const names = new Set(
      readdirSync(folder)
        .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
        .flatMap((file) =>
          [
            ...readFileSync(join(folder, file), 'utf8').matchAll(
              /defineTool\(\{\s*name: '([a-z_]+)'/g,
            ),
          ].map((match) => match[1]),
        ),
    )
    expect(names.size).toBeGreaterThan(40)
    for (const id of MODULE_IDS) {
      for (const tool of MODULES[id].mcpTools) expect(names, id).toContain(tool)
    }
  })
})

describe.skipIf(!process.env.DATABASE_URL)('ModulesService (#980)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(
    fn: (modules: ModulesService, tx: Tx, owner: string) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        const owner = await asSpecOwner(tx)
        const service = new ModulesService({
          db: tx,
        } as unknown as DatabaseService)
        await fn(service, tx, owner)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** Runs `write`, then the deferred checks, in a savepoint. */
  async function refused(tx: Tx, write: (n: Tx) => Promise<unknown>) {
    await expect(
      tx.transaction(async (n) => {
        await write(n)
        await n.execute(sql`set constraints all immediate`)
      }),
    ).rejects.toMatchObject({
      cause: expect.objectContaining({ code: '23514' }),
    })
    await tx.execute(sql`set constraints all deferred`)
  }

  it('says the same as the database’s registry', async () => {
    const rows = await db.execute<{
      module: string
      depends_on: string[]
      default_on: boolean
    }>(sql`select * from module_registry()`)
    expect(
      [...rows].map((row) => ({
        id: row.module,
        dependsOn: row.depends_on,
        defaultOn: row.default_on,
      })),
    ).toEqual(
      MODULE_IDS.map((id) => ({
        id,
        dependsOn: [...MODULES[id].dependsOn],
        defaultOn: MODULES[id].defaultOn,
      })),
    )
  })

  it('gives a new user the defaults', async () => {
    await inRollback(async (modules, tx, owner) => {
      const { modules: list, mcpToolsOff, mcpOff } = await modules.list(owner)
      expect(list).toEqual(
        MODULE_IDS.map((id) => ({ id, enabled: MODULES[id].defaultOn })),
      )
      // The MCP hides the tools of the modules off (#982).
      expect(mcpToolsOff).toContain('create_envelope')
      expect(mcpToolsOff).not.toContain('subscriptions')
      // No assistant for a new user (#1053): the MCP server answers none.
      expect(mcpOff).toBe(true)
      expect(await moduleIsOn(tx, owner, 'assistant')).toBe(false)
      expect(await moduleIsOn(tx, owner, 'subscriptions')).toBe(true)
      expect(await moduleIsOn(tx, owner, 'envelopes')).toBe(false)
    })
  })

  it('switches a module and what it carries, and keeps them', async () => {
    await inRollback(async (modules, tx, owner) => {
      const on = await modules.switch(owner, 'shared-budget', true)
      expect(on.changed).toEqual(['shared-expenses', 'shared-budget'])
      const off = await modules.switch(owner, 'shared-expenses', false)
      expect(off.changed).toEqual(['shared-expenses', 'shared-budget'])
      await tx.execute(sql`set constraints all immediate`)
      expect(await moduleIsOn(tx, owner, 'shared-budget')).toBe(false)
      expect(await modules.switch(owner, 'envelopes', false)).toMatchObject({
        changed: [],
      })
      const back = await modules.switch(owner, 'envelopes', true)
      expect(back.mcpToolsOff).not.toContain('create_envelope')
      expect((await modules.switch(owner, 'assistant', true)).mcpOff).toBe(
        false,
      )
    })
  })

  it('offers a kind of account only while its module is on (#983)', async () => {
    await inRollback(async (modules, tx, owner) => {
      // A new user: Placements and its kinds off, cash accounts always.
      expect(await accountTypeIsOn(tx, 'checking')).toBe(true)
      expect(await accountTypeIsOn(tx, 'brokerage')).toBe(false)
      expect(await ownModuleIsOn(tx, 'crypto')).toBe(false)
      await modules.switch(owner, 'pea', true)
      expect(await accountTypeIsOn(tx, 'brokerage')).toBe(true)
      expect(await accountTypeIsOn(tx, 'employee_savings')).toBe(true)
      expect(await accountTypeIsOn(tx, 'life_insurance')).toBe(false)
    })
  })

  it('switches on the chosen modules only, with what they need (#985)', async () => {
    await inRollback(async (modules, tx, owner) => {
      const chosen = await modules.choose(owner, ['crypto', 'envelopes'])
      await tx.execute(sql`set constraints all immediate`)
      const on = chosen.modules.filter((m) => m.enabled).map((m) => m.id)
      expect(on).toEqual(['envelopes', 'investments', 'crypto'])
      expect(await moduleIsOn(tx, owner, 'subscriptions')).toBe(false)
      expect(await moduleIsOn(tx, owner, 'investments')).toBe(true)
      const none = await modules.choose(owner, [])
      expect(none.modules.every((m) => !m.enabled)).toBe(true)
      expect(none.changed).toEqual(['envelopes', 'investments', 'crypto'])
    })
  })

  it('refuses a module on with what it depends on off', async () => {
    await inRollback(async (_modules, tx) => {
      await refused(tx, (n) =>
        n
          .insert(userModulesTable)
          .values({ module: 'shared-budget', enabled: true }),
      )
      await switchEveryModuleOn(tx)
      await tx.execute(sql`set constraints all immediate`)
      // Switching the parent off alone leaves the child on.
      await refused(tx, (n) =>
        n
          .update(userModulesTable)
          .set({ enabled: false })
          .where(sql`${userModulesTable.module} = 'shared-expenses'`),
      )
      // Its row gone, the parent is at its default: off.
      await refused(tx, (n) =>
        n
          .delete(userModulesTable)
          .where(sql`${userModulesTable.module} = 'shared-expenses'`),
      )
    })
  })

  it('refuses an unknown module', async () => {
    await inRollback(async (_modules, tx) => {
      await refused(tx, (n) =>
        n.insert(userModulesTable).values({ module: 'tolls', enabled: false }),
      )
    })
  })

  it('gives an admin account no modules', async () => {
    await inRollback(async (modules, tx) => {
      const admin = await asTableOwner(tx, async () => {
        const [made] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'spec-admin@capi.test',
            name: 'Admin',
            role: 'admin',
          })
          .returning({ id: usersTable.id })
        return made.id
      })
      expect(await modules.list(admin)).toEqual({
        modules: [],
        mcpToolsOff: [
          ...MODULE_IDS.flatMap((id) => MODULES[id].mcpTools),
          'testers_report',
        ],
        mcpOff: true,
      })
      expect(await moduleIsOn(tx, admin, 'subscriptions')).toBe(false)
      await expect(modules.switch(admin, 'envelopes', true)).rejects.toThrow(
        NotFoundException,
      )
      await setOwner(tx, admin)
      await expect(
        tx.transaction((n) =>
          n
            .insert(userModulesTable)
            .values({ module: 'envelopes', enabled: true }),
        ),
      ).rejects.toThrow()
    })
  })
})
