import { sql } from 'drizzle-orm'
import { instanceClaimTable } from '#/auth/auth.schema'
import type { DatabaseService } from '#/database/database.service'
import { acceptedTerms, adminAddress, usersTable } from '#/database/schema'

/**
 * The first sign-up of an instance: whether it is open, and the owner's two
 * accounts (#704) (#973: split out of `auth.service.ts`).
 */

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Arbitrary, app-wide key for the Postgres advisory lock that serialises
 * sign-ups, so two concurrent registrations can't both see an empty `users`
 * table and create a second account.
 */
const REGISTRATION_LOCK_KEY = 4_242_001

/** No account ever claimed the instance, and none exists. */
export async function registrationOpen(
  executor: Pick<Db, 'select'>,
): Promise<boolean> {
  const [claimed] = await executor
    .select({ id: instanceClaimTable.id })
    .from(instanceClaimTable)
    .limit(1)
  if (claimed) return false
  const [existing] = await executor
    .select({ id: usersTable.id })
    .from(usersTable)
    .limit(1)
  return !existing
}

/** Serialises concurrent sign-ups until the transaction ends. */
export async function lockRegistration(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${REGISTRATION_LOCK_KEY})`)
}

/**
 * The owner's account and, beside it, the instance's admin account; returns
 * the owner's row.
 */
export async function insertOwnerAccounts(
  tx: Tx,
  account: { email: string; name: string; passwordHash: string },
) {
  // Verified by the emailed link only (#567): no data before that, and
  // no shortcut when the server sends no email.
  const emailVerifiedAt = null
  const [created] = await tx
    .insert(usersTable)
    .values({
      ...account,
      // The owner's own money lives on a regular account, like a
      // friend's (#704).
      role: 'user',
      emailVerifiedAt,
      // The sign-up page says that creating the account accepts the
      // terms (#571); recorded with their version (#761).
      ...acceptedTerms(),
    })
    .returning()
  // The admin of the instance is a second account, holding no data
  // (#704, ADR 0009): it invites and manages the others (#546, #560).
  // Its plus address reaches the same mailbox; same password.
  await tx.insert(usersTable).values({
    ...account,
    email: adminAddress(account.email),
    role: 'admin',
    emailVerifiedAt,
    ...acceptedTerms(),
  })
  return created
}
