import type { Logger } from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { type DatabaseService, outsideOwnerScope } from './database.service'
import { usersTable } from './schema'

export interface EachOwnerOptions {
  logger: Logger
  /** Words of the warning when one owner's run fails. */
  failure: string
  /** Also run for the admin account, which holds no finances (#704). */
  withAdmin?: boolean
}

/**
 * Runs `fn` for every account, oldest first, each in a transaction of its
 * own as that owner (`asOwner`), and adds up what the runs return. One
 * owner's failure is logged (the error's name only) and never stops the
 * others'. For background jobs, outside any request.
 */
export function sumOverOwners(
  database: DatabaseService,
  options: EachOwnerOptions,
  fn: (ownerId: string) => Promise<number>,
): Promise<number> {
  return outsideOwnerScope(async () => {
    const owners = await database.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(options.withAdmin ? undefined : eq(usersTable.role, 'user'))
      .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
    let total = 0
    for (const { id } of owners) {
      try {
        total += await database.asOwner(id, () => fn(id))
      } catch (error) {
        options.logger.warn(
          `${options.failure} for an owner (${(error as Error).name})`,
        )
      }
    }
    return total
  })
}
