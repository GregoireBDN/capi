import { UnauthorizedException } from '@nestjs/common'
import { and, eq, gt } from 'drizzle-orm'
import { SIGN_UP_AGAIN_MS } from '#/auth/auth.constants'
import type { AuthService, SessionTokens } from '#/auth/auth.service'
import type { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { hashCode } from './invitation-code'
import { invitationsTable } from './invitations.schema'

interface SignUp {
  code: string
  email?: string
  password?: string
}

/**
 * The same sign-up sent again (#1916): the account was made, its answer got
 * lost on the phone's network. A used code opens nothing by itself: it takes
 * the account's own password, the address typed for a shared link, and the
 * first minutes after the account was made. The password is checked as a
 * sign-in's, under the same lockout. The code stands for the second step, as
 * it did for the sign-up whose answer was lost.
 *
 * @returns the new session, or null: the code is refused like any other.
 */
export async function signUpAgain(
  { db, auth }: { db: DatabaseService['db']; auth: AuthService },
  { code, email, password }: SignUp,
  { now, userAgent }: { now: Date; userAgent?: string },
): Promise<SessionTokens | null> {
  if (!password) return null
  const [made] = await db
    .select({
      email: usersTable.email,
      shared: invitationsTable.firstName,
    })
    .from(invitationsTable)
    .innerJoin(usersTable, eq(usersTable.id, invitationsTable.userId))
    .where(
      and(
        eq(invitationsTable.codeHash, hashCode(code)),
        gt(invitationsTable.usedAt, new Date(now.getTime() - SIGN_UP_AGAIN_MS)),
        eq(usersTable.status, 'active'),
        eq(usersTable.role, 'user'),
      ),
    )
  if (!made) return null
  if (
    made.shared !== null &&
    made.email.toLowerCase() !== email?.toLowerCase()
  ) {
    return null
  }
  try {
    return await auth.login({ email: made.email, password }, userAgent)
  } catch (error) {
    if (error instanceof UnauthorizedException) return null
    throw error
  }
}
