import { Injectable, Logger } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { DAY_MS } from '#/common/durations'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { EXAMPLE_USER } from '#/database/demo/demo-constants'
import { generateDemoData } from '#/database/demo/demo-data'
import { closedModules } from '#/database/request-scope/early-modules'
import { usersTable } from '#/database/schema'
import { holdsClosedKinds, takeOutClosedKinds } from './closed-kinds'

/** The example's figures are made again once they are this old. */
export const EXAMPLE_MAX_AGE_DAYS = 7

/** One maker at a time, whatever the number of API processes. */
const EXAMPLE_LOCK = 1538

/**
 * The example account (#1538, « Voir un exemple »): one account of
 * synthetic figures per instance, the demo generator's (#219), kept apart
 * from every user. It is made the first time someone asks to see it and
 * made again when its figures are a week old, so its months stay the
 * current ones. Nothing here reads or writes a user's rows.
 */
@Injectable()
export class ExampleService {
  private readonly logger = new Logger(ExampleService.name)

  constructor(private readonly database: DatabaseService) {}

  /**
   * Makes sure the example account is there and recent. In a transaction
   * of its own, outside the request's: whoever looks at the example
   * meanwhile keeps the old figures until the new ones are whole.
   */
  ensure(now = new Date()): Promise<void> {
    const closed = closedModules(EXAMPLE_USER.email)
    return outsideOwnerScope(() =>
      this.database.db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(${EXAMPLE_LOCK})`)
        const [example] = await tx
          .select({ id: usersTable.id, createdAt: usersTable.createdAt })
          .from(usersTable)
          .where(eq(usersTable.role, 'example'))
        if (example) {
          const age = now.getTime() - example.createdAt.getTime()
          const recent = age < EXAMPLE_MAX_AGE_DAYS * DAY_MS
          if (recent && !(await holdsClosedKinds(tx, example.id, closed))) {
            return
          }
          // Everything it holds goes with it (`ON DELETE CASCADE`).
          await tx.delete(usersTable).where(eq(usersTable.id, example.id))
        }
        const made = await generateDemoData(tx, { user: EXAMPLE_USER })
        const [{ id }] = await tx
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.role, 'example'))
        await takeOutClosedKinds(tx, id, closed)
        // The generator wrote as the example account: no owner is left on
        // the connection once this transaction ends (`set_config` is local).
        this.logger.log(
          `Example account made (${made.counts.accounts} accounts, ${made.counts.transactions} operations)`,
        )
      }),
    )
  }
}
