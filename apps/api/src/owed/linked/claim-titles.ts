import { asc, inArray, sql } from 'drizzle-orm'
import { TextLockedError } from '#/common/encryption/user-text'
import type { DatabaseService } from '#/database/database.service'
import { sharedClaimsTable } from './linked.schema'

const c = sharedClaimsTable

/**
 * Claims as a notification shows them: their title and day, and whether
 * they are fully repaid. A notification is written by a job (#749), which
 * never reads a text under a shared object's key (#750): then the titles are
 * left empty and the lines show the day only.
 */
export async function claimsOf(
  db: DatabaseService['db'],
  ids: string[],
): Promise<{ title: string; bookedOn: string; fullyRepaid: boolean }[]> {
  const fields = {
    bookedOn: c.bookedOn,
    fullyRepaid: sql<boolean>`${c.toRepaidCents} + ${c.fromForgivenCents} >= ${c.amountCents}`,
  }
  const read = (withTitle: boolean) =>
    db
      .select(withTitle ? { ...fields, title: c.title } : fields)
      .from(c)
      .where(inArray(c.id, ids))
      .orderBy(asc(c.bookedOn), asc(c.id))
  try {
    return (await read(true)) as {
      title: string
      bookedOn: string
      fullyRepaid: boolean
    }[]
  } catch (error) {
    if (!(error instanceof TextLockedError)) throw error
    return (await read(false)).map((row) => ({ ...row, title: '' }))
  }
}
