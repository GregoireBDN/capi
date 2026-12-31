import { asc, inArray, sql } from 'drizzle-orm'
import { TextLockedError } from '#/common/encryption/user-text'
import type { DatabaseService } from '#/database/database.service'
import { sharedClaimsTable } from './linked.schema'

const c = sharedClaimsTable

/** Checked against the notices' reader where it is registered. */
interface ClaimRow {
  title: string
  bookedOn: string
  fullyRepaid: boolean
  amountCents: number
  repaidCents: number
  remainingCents: number
  disputeNote: string | null
}

/** What is still owed on a claim, whichever side noted the repayments. */
export const remainingCents = sql<number>`(${c.amountCents} - ${c.fromForgivenCents} - greatest(${c.fromRepaidCents}, ${c.toRepaidCents}))::bigint`

/**
 * Claims as a notification tells them (their title and day) and as its email
 * shows them (their amounts too, the owner, 2026-12-31). A notification is
 * written by a job (#749), which never reads a text under a shared object's
 * key (#750): then the titles are left empty and the notes out.
 */
export async function claimsOf(
  db: DatabaseService['db'],
  ids: string[],
): Promise<ClaimRow[]> {
  const fields = {
    bookedOn: c.bookedOn,
    amountCents: c.amountCents,
    repaidCents: c.toRepaidCents,
    remainingCents: remainingCents.mapWith(Number),
    fullyRepaid: sql<boolean>`${c.toRepaidCents} + ${c.fromForgivenCents} >= ${c.amountCents}`,
  }
  const texts = { title: c.title, disputeNote: c.disputeNote }
  const read = (withTexts: boolean) =>
    db
      .select(withTexts ? { ...fields, ...texts } : fields)
      .from(c)
      .where(inArray(c.id, ids))
      .orderBy(asc(c.bookedOn), asc(c.id))
  try {
    return (await read(true)) as ClaimRow[]
  } catch (error) {
    if (!(error instanceof TextLockedError)) throw error
    return (await read(false)).map((row) => ({
      ...row,
      title: '',
      disputeNote: null,
    }))
  }
}
