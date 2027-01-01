import { and, eq, inArray } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import {
  oauthAuthorizationCodesTable,
  oauthGrantsTable,
  oauthTokensTable,
} from '#/auth/oauth/oauth.schema'
import { newKeyPair, wrap } from '#/common/encryption/user-keys'
import type { DatabaseService } from '#/database/database.service'
import {
  type UserKeyWrapper,
  type UserKeyWrapperKind,
  userKeysTable,
  userKeyWrappersTable,
} from './user-keys.schema'

export const USER_KEY_ERRORS = {
  /** The session cannot open the data key: unlock first. */
  LOCKED: 'Data key locked',
  WRONG_RECOVERY_KEY: 'Wrong recovery key',
  /**
   * A reset without the recovery key would lose the encrypted text: the
   * page must say so and ask again with `loseEncryptedText` (#745).
   */
  RECOVERY_KEY_NEEDED: 'Recovery key needed',
  WRONG_PASSWORD: 'Wrong password',
  NO_KEY: 'No data key',
} as const

/** The database, or a transaction of it. */
export type Executor = DatabaseService['db']

/** What the app shows of a user's keys; never a key. */
export interface UserKeyStatus {
  /** The user has a data key (created at their first password or PRF sign-in). */
  hasKey: boolean
  /** This session holds it (wrapped by its cookie secret). */
  unlocked: boolean
  /** `none`: never made; `unconfirmed`: shown, not typed back yet. */
  recoveryKey: 'none' | 'unconfirmed' | 'confirmed'
  /** Passkeys that open the data key, of all the user's passkeys. */
  passkeysProtected: number
  passkeysTotal: number
}

/** Session secret (cookie) and its stored wrapped copy (refresh token row). */
export interface SessionKeyGrant {
  secret: string
  stored: string
}

/**
 * What a passkey sign-in can carry the data key from (#789, #566): the
 * browser's current session, or the password step this Face ID completes.
 */
export interface CarriedKey {
  refreshToken: string | undefined
  secret: string | undefined
  /** The key the password of the same sign-in opened, if any. */
  challengeKey?: Buffer | null
}

/** What a wrapper of the data key is opened with. */
export type WrapperSecret =
  | { kind: 'password'; password: string }
  | { kind: 'recovery'; recoveryKey: Buffer }
  | { kind: 'passkey'; passkeyId: string; prfOutput: Buffer }

export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex')

/**
 * The copies of the old data key held by the user's tokens (#748): a key
 * made anew leaves them nothing to open, so they read « Verrouillé »
 * until the owner makes a new token or connection.
 */
export async function dropTokenCopies(
  executor: Executor,
  userId: string,
): Promise<void> {
  await executor
    .update(personalAccessTokensTable)
    .set({ dataKey: null })
    .where(eq(personalAccessTokensTable.userId, userId))
  const grants = executor
    .select({ id: oauthGrantsTable.id })
    .from(oauthGrantsTable)
    .where(eq(oauthGrantsTable.userId, userId))
  await executor
    .update(oauthTokensTable)
    .set({ dataKey: null })
    .where(inArray(oauthTokensTable.grantId, grants))
  await executor
    .update(oauthAuthorizationCodesTable)
    .set({ dataKey: null })
    .where(eq(oauthAuthorizationCodesTable.userId, userId))
}

export async function findWrapper(
  executor: Executor,
  userId: string,
  kind: Exclude<UserKeyWrapperKind, 'passkey'>,
): Promise<UserKeyWrapper | undefined> {
  const [row] = await executor
    .select()
    .from(userKeyWrappersTable)
    .where(
      and(
        eq(userKeyWrappersTable.userId, userId),
        eq(userKeyWrappersTable.kind, kind),
      ),
    )
  return row
}

export async function hasKeys(
  executor: Executor,
  userId: string,
): Promise<boolean> {
  const [row] = await executor
    .select({ id: userKeysTable.id })
    .from(userKeysTable)
    .where(eq(userKeysTable.userId, userId))
  return !!row
}

export async function createKeys(
  tx: Executor,
  userId: string,
  dataKey: Buffer,
): Promise<void> {
  const pair = newKeyPair()
  await tx.insert(userKeysTable).values({
    userId,
    publicKey: pair.publicKey,
    wrappedPrivateKey: wrap(dataKey, pair.privateKey, userId, 'private-key'),
  })
}
