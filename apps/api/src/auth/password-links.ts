import { BadRequestException, type Logger } from '@nestjs/common'
import * as crypto from 'node:crypto'
import { and, eq, isNull, ne } from 'drizzle-orm'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { oauthGrantsTable } from '#/auth/oauth/oauth.schema'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import {
  passwordResetTokensTable,
  refreshTokensTable,
} from '#/auth/auth.schema'
import type { DatabaseService } from '#/database/database.service'
import { env } from '#/config/env'
import { usersTable } from '#/database/schema'
import { AUTH_ERRORS, PASSWORD_RESET_TTL_MS } from './auth.constants'
import { hashToken } from './refresh-tokens'

/**
 * Reset links and what a new password ends (#973: split out of
 * `auth.service.ts`).
 */

type Db = DatabaseService['db']

/** Marks every unused reset link of the user as used. */
async function spendResetTokens(
  db: Db,
  userId: string,
  now: Date,
): Promise<void> {
  await db
    .update(passwordResetTokensTable)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetTokensTable.userId, userId),
        isNull(passwordResetTokensTable.usedAt),
      ),
    )
}

/** A new reset link for `userId`; only the latest one works. */
export async function newResetLink(db: Db, userId: string): Promise<string> {
  // Only the latest link works: earlier unused ones are spent.
  await spendResetTokens(db, userId, new Date())

  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS)

  await db.insert(passwordResetTokensTable).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  })

  return `${env.APP_URL}/reset-password?token=${token}`
}

/** The unused, unexpired reset link of `token`; 400 otherwise. */
export async function resetLinkOf(
  db: Db,
  token: string,
): Promise<{ id: string; userId: string }> {
  const [record] = await db
    .select()
    .from(passwordResetTokensTable)
    .where(
      and(
        eq(passwordResetTokensTable.tokenHash, hashToken(token)),
        isNull(passwordResetTokensTable.usedAt),
      ),
    )

  if (!record || record.expiresAt < new Date()) {
    throw new BadRequestException(AUTH_ERRORS.INVALID_RESET_TOKEN)
  }
  return record
}

/** Spends the link first: a concurrent use of the same link loses (400). */
export async function spendResetLink(
  db: Db,
  linkId: string,
  now: Date,
): Promise<void> {
  const [spent] = await db
    .update(passwordResetTokensTable)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetTokensTable.id, linkId),
        isNull(passwordResetTokensTable.usedAt),
      ),
    )
    .returning({ id: passwordResetTokensTable.id })
  if (!spent) throw new BadRequestException(AUTH_ERRORS.INVALID_RESET_TOKEN)
}

/** Whether nobody ever verified the address of this account. */
async function addressNeverVerified(db: Db, userId: string): Promise<boolean> {
  const [user] = await db
    .select({ emailVerifiedAt: usersTable.emailVerifiedAt })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
  return user?.emailVerifiedAt === null
}

/** What a new password ends besides the other sessions. */
export interface PasswordChangeEnd {
  now: Date
  /** The session that made the change, kept; null ends them all. */
  keepFamilyId: string | null
  revokeAccessTokens: boolean
}

/**
 * After a reset or a change: revokes every refresh-token family of the
 * user but `keepFamilyId`, spends pending reset links and, when asked,
 * revokes the personal access tokens and the remote MCP connections (OAuth
 * grants, #78, whose tokens die with them). The access JWTs of the ended
 * sessions are refused at once by `JwtGuard` (their `sid`, #829).
 *
 * An account whose address was never verified (#1747) was made from a link
 * to share by whoever typed that address, and only a reset reaches here for
 * it (it may not change its password): the address's owner takes it, and
 * nothing set up before stays. Its passkeys go, each with its copy of the
 * data key (foreign key), and its access tokens whatever was asked.
 */
export async function endSessionsAfterPasswordChange(
  deps: { db: Db; logger: Logger },
  userId: string,
  { now, keepFamilyId, revokeAccessTokens }: PasswordChangeEnd,
): Promise<void> {
  const { db, logger } = deps
  const unproven = await addressNeverVerified(db, userId)
  const ended = await db
    .update(refreshTokensTable)
    .set({ revokedAt: now, revokedReason: 'password' })
    .where(
      and(
        eq(refreshTokensTable.userId, userId),
        isNull(refreshTokensTable.revokedAt),
        keepFamilyId
          ? ne(refreshTokensTable.familyId, keepFamilyId)
          : undefined,
      ),
    )
    .returning({ familyId: refreshTokensTable.familyId })
  const families = new Set(ended.map((row) => row.familyId)).size
  if (families > 0) logger.log(`Sessions ended: password (${families})`)
  await spendResetTokens(db, userId, now)
  if (unproven) {
    await db
      .delete(webauthnCredentialsTable)
      .where(eq(webauthnCredentialsTable.userId, userId))
  }
  if (!revokeAccessTokens && !unproven) return
  await db
    .update(personalAccessTokensTable)
    .set({ revokedAt: now })
    .where(
      and(
        eq(personalAccessTokensTable.userId, userId),
        isNull(personalAccessTokensTable.revokedAt),
      ),
    )
  await db
    .update(oauthGrantsTable)
    .set({ revokedAt: now })
    .where(
      and(
        eq(oauthGrantsTable.userId, userId),
        isNull(oauthGrantsTable.revokedAt),
      ),
    )
}
