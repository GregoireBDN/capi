import {
  BadRequestException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common'
import * as crypto from 'node:crypto'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { emailVerificationTokensTable } from '#/auth/auth.schema'
import type { DatabaseService } from '#/database/database.service'
import { env } from '#/config/env'
import { adminAddress, usersTable } from '#/database/schema'
import { setOwner } from '#/database/owner-scope'
import { noticeInvitationAccepted } from './invitations/invitation-notices'
import { invitationsTable } from './invitations/invitations.schema'
import { AUTH_ERRORS, EMAIL_VERIFICATION_TTL_MS } from './auth.constants'
import { hashToken } from './refresh-tokens'

/**
 * The emailed link that verifies an address (#567) (#973: split out of
 * `auth.service.ts`).
 */

type Db = DatabaseService['db']

const logger = new Logger('EmailVerification')

/** What sends the link (`EmailService`). */
export interface VerificationMailer {
  sendEmailVerification(to: string, verifyUrl: string): Promise<unknown>
}

/** Stores a new link (its hash only) and emails it. */
export async function sendVerificationEmail(
  deps: { db: Db; email: VerificationMailer },
  userId: string,
  email: string,
): Promise<void> {
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS)

  await deps.db.insert(emailVerificationTokensTable).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  })

  const verifyUrl = `${env.APP_URL}/verify-email?token=${token}`
  await deps.email.sendEmailVerification(email, verifyUrl)
}

/**
 * At sign-up: the account exists, so a mailer down must not lose the session.
 * The waiting page sends the link again (« Renvoyer »).
 */
export async function askToVerifyEmail(
  deps: { db: Db; email: VerificationMailer },
  user: { id: string; email: string },
): Promise<void> {
  await sendVerificationEmail(deps, user.id, user.email).catch(() =>
    logger.warn('Verification email not sent at sign-up'),
  )
}

/**
 * Whether the account was made from a link to share (#1693): its guest
 * typed the address, which the sign-up proved to nobody.
 */
async function madeFromSharedLink(db: Db, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: invitationsTable.id })
    .from(invitationsTable)
    .where(
      and(
        eq(invitationsTable.userId, userId),
        isNotNull(invitationsTable.firstName),
      ),
    )
    .limit(1)
  return !!row
}

/**
 * Verifies the address of an unused, unexpired link; 400 otherwise.
 *
 * The link of an account made from a link to share counts only from that
 * account's own session (#1747): whoever typed someone else's address there
 * holds the session and not the email, the address's owner holds the email
 * and not the session, and neither alone opens the account. Refused with a
 * 401 and left unused, so the same link works once signed in.
 */
export async function verifyEmail(
  db: Db,
  token: string,
  sessionUserId: string | null = null,
): Promise<void> {
  const [record] = await db
    .select()
    .from(emailVerificationTokensTable)
    .where(
      and(
        eq(emailVerificationTokensTable.tokenHash, hashToken(token)),
        isNull(emailVerificationTokensTable.usedAt),
      ),
    )

  if (!record || record.expiresAt < new Date()) {
    throw new BadRequestException(AUTH_ERRORS.INVALID_VERIFICATION_LINK)
  }
  if (
    sessionUserId !== record.userId &&
    (await madeFromSharedLink(db, record.userId))
  ) {
    throw new UnauthorizedException(AUTH_ERRORS.SIGN_IN_TO_VERIFY)
  }

  const now = new Date()
  await db.transaction(async (tx) => {
    const [user] = await tx
      .update(usersTable)
      .set({ emailVerifiedAt: now })
      .where(eq(usersTable.id, record.userId))
      .returning({
        id: usersTable.id,
        email: usersTable.email,
        role: usersTable.role,
      })
    // The owner's admin account (#704) is the plus address of the same
    // mailbox: one link proves both.
    if (user) await verifySibling(tx, user, now)
    await tx
      .update(emailVerificationTokensTable)
      .set({ usedAt: now })
      .where(eq(emailVerificationTokensTable.id, record.id))
    // Who asked to link with this address learns they joined (#580): at this
    // moment for a shared link (#1693), whose sign-up proved no address.
    if (user?.role === 'user') {
      await setOwner(tx, user.id)
      await noticeInvitationAccepted(tx)
    }
  })
}

async function verifySibling(
  db: Pick<Db, 'update'>,
  user: { email: string; role: string },
  now: Date,
): Promise<void> {
  const sibling =
    user.role === 'admin'
      ? user.email.replace(/\+admin@(?=[^@]*$)/, '@')
      : adminAddress(user.email)
  await db
    .update(usersTable)
    .set({ emailVerifiedAt: now })
    .where(
      and(
        eq(usersTable.email, sibling),
        eq(usersTable.role, user.role === 'admin' ? 'user' : 'admin'),
        isNull(usersTable.emailVerifiedAt),
      ),
    )
}
