import { and, eq, gt, ne, sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { hashCode, live } from './invitation-code'
import { invitationsTable } from './invitations.schema'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

type Claim = { userId: string } | { refused: 'spent' | 'email taken' }

/**
 * Gives a shared link its user (#1693): the guest typed their email, which
 * makes an `invited` user like an emailed invitation does, but not verified.
 * Until the account is finished they may come back with another address. The
 * invitation's row is locked, so two tries at once make one user.
 */
export async function claimSharedInvitation(
  db: Db,
  { code, email }: { code: string; email: string },
  now: Date,
): Promise<Claim> {
  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .select({
        id: invitationsTable.id,
        userId: invitationsTable.userId,
        firstName: invitationsTable.firstName,
        tester: invitationsTable.tester,
      })
      .from(invitationsTable)
      .where(
        and(
          eq(invitationsTable.codeHash, hashCode(code)),
          live(),
          gt(invitationsTable.expiresAt, now),
        ),
      )
      .for('update')
    if (!invitation?.firstName) return { refused: 'spent' }
    if (await taken(tx, email, invitation.userId)) {
      return { refused: 'email taken' }
    }
    if (invitation.userId) {
      await tx
        .update(usersTable)
        .set({ email })
        .where(eq(usersTable.id, invitation.userId))
      return { userId: invitation.userId }
    }
    const [user] = await tx
      .insert(usersTable)
      .values({
        email,
        name: invitation.firstName,
        status: 'invited',
        role: 'user',
        testerSince: invitation.tester ? now : null,
      })
      .onConflictDoNothing({ target: usersTable.email })
      .returning({ id: usersTable.id })
    if (!user) return { refused: 'email taken' }
    await tx
      .update(invitationsTable)
      .set({ userId: user.id })
      .where(eq(invitationsTable.id, invitation.id))
    return { userId: user.id }
  })
}

/** Whether another account has this address, whatever its capitals. */
async function taken(
  tx: Tx,
  email: string,
  ownId: string | null,
): Promise<boolean> {
  const [other] = await tx
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(
      and(
        sql`lower(${usersTable.email}) = lower(${email})`,
        ownId ? ne(usersTable.id, ownId) : undefined,
      ),
    )
    .limit(1)
  return other !== undefined
}
