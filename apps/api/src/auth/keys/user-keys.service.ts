import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { createHash, randomBytes } from 'node:crypto'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { refreshTokensTable } from '#/auth/auth.schema'
import {
  oauthAuthorizationCodesTable,
  oauthGrantsTable,
  oauthTokensTable,
} from '#/auth/oauth/oauth.schema'
import { readKeyCookie, readRefreshCookie } from '#/auth/session-cookies'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import {
  HKDF_KDF,
  newDataKey,
  newKeyPair,
  newRecoveryKey,
  newSalt,
  parseRecoveryKey,
  PASSWORD_KDF,
  passkeyKey,
  passwordKey,
  recoveryKeyKey,
  sessionKey,
  unwrap,
  UnwrapError,
  wrap,
} from '#/common/encryption/user-keys'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'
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
type Executor = DatabaseService['db']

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

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex')

/**
 * Each user's data key (ADR 0011 B1, #745): created at their first sign-in
 * that can keep it (a password, or a passkey giving a PRF output), opened
 * at each sign-in, held by the session only wrapped by a secret of its
 * cookie, re-wrapped when the password changes, and given back by the
 * recovery key after a forgotten password.
 *
 * Nothing here logs a key, a secret or a password; refusals carry fixed
 * messages.
 */
@Injectable()
export class UserKeysService {
  private readonly logger = new Logger(UserKeysService.name)

  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  /* Sign-in ------------------------------------------------------------- */

  /**
   * After a right password: the data key, created on the first such
   * sign-in. Null for an admin account (it holds no data, #704) and when
   * no password wrapper exists (a key made with a passkey only).
   */
  async openWithPassword(
    user: { id: string; role: string },
    password: string,
  ): Promise<Buffer | null> {
    if (user.role === 'admin') return null
    const wrapper = await this.wrapper(user.id, 'password')
    if (wrapper) {
      try {
        const key = await passwordKey(password, wrapper.salt, wrapper.kdf)
        return unwrap(key, wrapper.wrappedKey, user.id, 'password')
      } catch (error) {
        if (!(error instanceof UnwrapError)) throw error
        // A password the hash accepted but the wrapper refuses: the key
        // was re-made elsewhere (a reset racing). The session stays locked.
        this.logger.warn('Data key: the password wrapper does not open')
        return null
      }
    }
    if (await this.hasKey(user.id)) return null
    const dataKey = newDataKey()
    await this.db.db.transaction(async (tx) => {
      await this.createKeys(tx, user.id, dataKey)
      await this.putWrapper(tx, user.id, dataKey, {
        kind: 'password',
        password,
      })
    })
    this.logger.log('Data key created')
    return dataKey
  }

  /**
   * After a verified passkey sign-in: the data key when the passkey gave a
   * PRF output that opens it, or creates it when the user has none yet
   * (an account made with a passkey only). Null otherwise.
   */
  async openWithPasskey(
    user: { id: string; role: string },
    passkeyId: string,
    prfOutput: Buffer | undefined,
  ): Promise<Buffer | null> {
    if (user.role === 'admin' || !prfOutput) return null
    const [wrapper] = await this.db.db
      .select()
      .from(userKeyWrappersTable)
      .where(
        and(
          eq(userKeyWrappersTable.userId, user.id),
          eq(userKeyWrappersTable.passkeyId, passkeyId),
        ),
      )
    if (wrapper) {
      try {
        return unwrap(
          passkeyKey(prfOutput, wrapper.salt),
          wrapper.wrappedKey,
          user.id,
          'passkey',
        )
      } catch (error) {
        if (!(error instanceof UnwrapError)) throw error
        this.logger.warn('Data key: the passkey wrapper does not open')
        return null
      }
    }
    if (await this.hasKey(user.id)) return null
    const dataKey = newDataKey()
    await this.db.db.transaction(async (tx) => {
      await this.createKeys(tx, user.id, dataKey)
      await this.putWrapper(tx, user.id, dataKey, {
        kind: 'passkey',
        passkeyId,
        prfOutput,
      })
    })
    this.logger.log('Data key created')
    return dataKey
  }

  /**
   * The data key for a passkey sign-in made from a browser whose session
   * already holds it (#789: « Ouvrir » the vault asks a fresh sign-in, and a
   * passkey without its own wrapper used to hand back a locked session).
   * The passkey opens it when it can; otherwise the current session's copy
   * (its refresh token and `data_key` secret, the same user) goes on to the
   * new one, and a PRF output with no wrapper yet lets this passkey open the
   * key from now on. Nothing is carried from another user's session.
   */
  async openForPasskeySignIn(
    user: { id: string; role: string },
    passkeyId: string,
    prfOutput: Buffer | undefined,
    current: { refreshToken: string | undefined; secret: string | undefined },
  ): Promise<Buffer | null> {
    const opened = await this.openWithPasskey(user, passkeyId, prfOutput)
    if (opened || user.role === 'admin') return opened
    const carried = await this.sessionDataKey(
      user.id,
      current.refreshToken,
      current.secret,
    )
    if (!carried) return null
    if (prfOutput) {
      const [wrapper] = await this.db.db
        .select({ id: userKeyWrappersTable.id })
        .from(userKeyWrappersTable)
        .where(
          and(
            eq(userKeyWrappersTable.userId, user.id),
            eq(userKeyWrappersTable.passkeyId, passkeyId),
          ),
        )
      if (!wrapper) {
        await this.protectWithPasskey(user.id, carried, passkeyId, prfOutput)
        this.logger.log('Data key: passkey protected at sign-in')
      }
    }
    return carried
  }

  /** The data key from the recovery key, or a 400. */
  async openWithRecoveryKey(userId: string, text: string): Promise<Buffer> {
    const bytes = parseRecoveryKey(text)
    const wrapper = await this.wrapper(userId, 'recovery')
    if (!bytes || !wrapper) {
      throw new BadRequestException(USER_KEY_ERRORS.WRONG_RECOVERY_KEY)
    }
    try {
      return unwrap(
        recoveryKeyKey(bytes, wrapper.salt),
        wrapper.wrappedKey,
        userId,
        'recovery',
      )
    } catch (error) {
      if (!(error instanceof UnwrapError)) throw error
      throw new BadRequestException(USER_KEY_ERRORS.WRONG_RECOVERY_KEY)
    }
  }

  /* Session ------------------------------------------------------------- */

  /**
   * A new session secret for the data key: the secret goes in the session's
   * cookie only, the wrapped copy on its refresh token row.
   */
  sessionGrant(
    userId: string,
    dataKey: Buffer,
    purpose: 'session' | 'challenge' = 'session',
  ): SessionKeyGrant {
    const secret = randomBytes(32)
    const salt = newSalt()
    return {
      secret: secret.toString('base64url'),
      stored: `${salt}.${wrap(sessionKey(secret, salt), dataKey, userId, purpose)}`,
    }
  }

  /**
   * The data key this session holds: its live refresh token's wrapped copy,
   * opened by the cookie's secret. Null when either is missing or they do
   * not match.
   */
  async sessionDataKey(
    userId: string,
    refreshToken: string | undefined,
    secret: string | undefined,
  ): Promise<Buffer | null> {
    if (!refreshToken || !secret) return null
    const [row] = await this.db.db
      .select({ sessionKey: refreshTokensTable.sessionKey })
      .from(refreshTokensTable)
      .where(
        and(
          eq(refreshTokensTable.tokenHash, hashToken(refreshToken)),
          eq(refreshTokensTable.userId, userId),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
    return this.openGrant(userId, row?.sessionKey, secret, 'session')
  }

  /**
   * A grant made by `sessionGrant`, opened by its secret: null when either
   * is missing or they do not match. The second step of a sign-in (#566)
   * carries its `challenge` grant in its token, the secret in the cookie.
   */
  openGrant(
    userId: string,
    stored: string | null | undefined,
    secret: string | undefined,
    purpose: 'session' | 'challenge',
  ): Buffer | null {
    if (!stored || !secret) return null
    const dot = stored.indexOf('.')
    if (dot < 0) return null
    try {
      return unwrap(
        sessionKey(Buffer.from(secret, 'base64url'), stored.slice(0, dot)),
        stored.slice(dot + 1),
        userId,
        purpose,
      )
    } catch (error) {
      if (!(error instanceof UnwrapError)) throw error
      return null
    }
  }

  /**
   * Hands the data key to the session of `refreshToken` (an unlock after
   * a sign-in that could not open it). Returns the cookie secret, or null
   * when the session is gone.
   */
  async grantToSession(
    userId: string,
    refreshToken: string | undefined,
    dataKey: Buffer,
  ): Promise<string | null> {
    if (!refreshToken) return null
    const grant = this.sessionGrant(userId, dataKey)
    const updated = await this.db.db
      .update(refreshTokensTable)
      .set({ sessionKey: grant.stored })
      .where(
        and(
          eq(refreshTokensTable.tokenHash, hashToken(refreshToken)),
          eq(refreshTokensTable.userId, userId),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
      .returning({ id: refreshTokensTable.id })
    return updated.length > 0 ? grant.secret : null
  }

  /**
   * The data key a new token gets a copy of (#748: an access token, an
   * approved MCP connection): the session's own. Null for a user who has
   * none (an admin, or nobody signed in with a password yet); 423 when the
   * user has one but this session is locked, so the token is never made
   * blind to their labels.
   */
  async dataKeyForNewToken(
    userId: string,
    request: FastifyRequest,
  ): Promise<Buffer | null> {
    const dataKey = await this.sessionDataKey(
      userId,
      readRefreshCookie(request),
      readKeyCookie(request),
    )
    if (dataKey) return dataKey
    if (await this.hasKey(userId)) {
      throw new HttpException(USER_KEY_ERRORS.LOCKED, HttpStatus.LOCKED)
    }
    return null
  }

  /* Status, recovery key, passkeys ---------------------------------------- */

  async status(userId: string, unlocked: boolean): Promise<UserKeyStatus> {
    const [keys] = await this.db.db
      .select({ recoveryConfirmedAt: userKeysTable.recoveryConfirmedAt })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))
    const wrappers = keys
      ? await this.db.db
          .select({ kind: userKeyWrappersTable.kind })
          .from(userKeyWrappersTable)
          .where(eq(userKeyWrappersTable.userId, userId))
      : []
    const passkeys = await this.db.db
      .select({ id: webauthnCredentialsTable.id })
      .from(webauthnCredentialsTable)
      .where(eq(webauthnCredentialsTable.userId, userId))
    const hasRecovery = wrappers.some((w) => w.kind === 'recovery')
    return {
      hasKey: !!keys,
      unlocked: !!keys && unlocked,
      recoveryKey: !hasRecovery
        ? 'none'
        : keys?.recoveryConfirmedAt
          ? 'confirmed'
          : 'unconfirmed',
      passkeysProtected: wrappers.filter((w) => w.kind === 'passkey').length,
      passkeysTotal: passkeys.length,
    }
  }

  /**
   * A new recovery key, shown once: it replaces the previous one, which no
   * longer opens anything, and waits to be typed back.
   */
  async createRecoveryKey(userId: string, dataKey: Buffer): Promise<string> {
    const recovery = newRecoveryKey()
    await this.db.db.transaction(async (tx) => {
      await this.putWrapper(tx, userId, dataKey, {
        kind: 'recovery',
        recoveryKey: recovery.bytes,
      })
      await tx
        .update(userKeysTable)
        .set({ recoveryConfirmedAt: null })
        .where(eq(userKeysTable.userId, userId))
    })
    this.logger.log('Recovery key created')
    return recovery.text
  }

  /** The user typed their recovery key back: it is kept. */
  async confirmRecoveryKey(userId: string, text: string): Promise<void> {
    await this.openWithRecoveryKey(userId, text)
    await this.db.db
      .update(userKeysTable)
      .set({ recoveryConfirmedAt: new Date() })
      .where(eq(userKeysTable.userId, userId))
  }

  /** Lets a passkey open the data key, from its PRF output. */
  async protectWithPasskey(
    userId: string,
    dataKey: Buffer,
    passkeyId: string,
    prfOutput: Buffer,
  ): Promise<void> {
    await this.db.db.transaction((tx) =>
      this.putWrapper(tx, userId, dataKey, {
        kind: 'passkey',
        passkeyId,
        prfOutput,
      }),
    )
  }

  /** The user's passkeys that do not open the data key yet. */
  async passkeysWithoutWrapper(userId: string): Promise<string[]> {
    const [passkeys, wrappers] = await Promise.all([
      this.db.db
        .select({
          id: webauthnCredentialsTable.id,
          credentialId: webauthnCredentialsTable.credentialId,
        })
        .from(webauthnCredentialsTable)
        .where(eq(webauthnCredentialsTable.userId, userId)),
      this.db.db
        .select({ passkeyId: userKeyWrappersTable.passkeyId })
        .from(userKeyWrappersTable)
        .where(eq(userKeyWrappersTable.userId, userId)),
    ])
    const covered = new Set(wrappers.map((w) => w.passkeyId))
    return passkeys.filter((p) => !covered.has(p.id)).map((p) => p.credentialId)
  }

  /* Passwords ------------------------------------------------------------- */

  /**
   * A password change (the current one checked by the caller): the data key
   * is wrapped again for the new password, opened with the current one, or
   * with this session's copy when the current password had no wrapper.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    sessionDataKey: Buffer | null,
  ): Promise<void> {
    if (!(await this.hasKey(userId))) return
    let dataKey = sessionDataKey
    const wrapper = await this.wrapper(userId, 'password')
    if (wrapper) {
      try {
        dataKey = unwrap(
          await passwordKey(currentPassword, wrapper.salt, wrapper.kdf),
          wrapper.wrappedKey,
          userId,
          'password',
        )
      } catch (error) {
        if (!(error instanceof UnwrapError)) throw error
      }
    }
    if (!dataKey) {
      // Nothing opens the key: the old wrapper is dropped rather than left
      // for a password that no longer signs in.
      if (wrapper) {
        await this.db.db
          .delete(userKeyWrappersTable)
          .where(eq(userKeyWrappersTable.id, wrapper.id))
      }
      this.logger.warn('Data key: password changed while locked')
      return
    }
    const key = dataKey
    await this.db.db.transaction((tx) =>
      this.putWrapper(tx, userId, key, {
        kind: 'password',
        password: newPassword,
      }),
    )
  }

  /**
   * Checked before a password reset spends its link: without the recovery
   * key, a user who has a data key must have been told the encrypted text
   * will be lost. Returns the data key the recovery key opens, if given.
   */
  async beforeReset(
    userId: string,
    {
      recoveryKey,
      loseEncryptedText,
    }: { recoveryKey?: string; loseEncryptedText?: boolean },
  ): Promise<Buffer | null> {
    if (!(await this.hasKey(userId))) return null
    if (recoveryKey) return this.openWithRecoveryKey(userId, recoveryKey)
    if (!loseEncryptedText) {
      throw new BadRequestException(USER_KEY_ERRORS.RECOVERY_KEY_NEEDED)
    }
    return null
  }

  /**
   * After a reset: with the data key (the recovery key opened it), it is
   * wrapped for the new password; without it, the user's keys are made
   * anew and what the old key encrypted can no longer be read.
   */
  async afterReset(
    user: { id: string; role: string },
    newPassword: string,
    dataKey: Buffer | null,
  ): Promise<void> {
    if (dataKey) {
      await this.db.db.transaction((tx) =>
        this.putWrapper(tx, user.id, dataKey, {
          kind: 'password',
          password: newPassword,
        }),
      )
      return
    }
    if (!(await this.hasKey(user.id))) return
    await this.db.db
      .delete(userKeysTable)
      .where(eq(userKeysTable.userId, user.id))
    await this.dropTokenCopies(user.id)
    this.logger.warn('Data key replaced after a reset without recovery key')
    await this.openWithPassword(user, newPassword)
  }

  /* Internals ------------------------------------------------------------- */

  /**
   * The copies of the old data key held by the user's tokens (#748): a key
   * made anew leaves them nothing to open, so they read « Verrouillé »
   * until the owner makes a new token or connection.
   */
  private async dropTokenCopies(userId: string): Promise<void> {
    await this.db.db
      .update(personalAccessTokensTable)
      .set({ dataKey: null })
      .where(eq(personalAccessTokensTable.userId, userId))
    const grants = this.db.db
      .select({ id: oauthGrantsTable.id })
      .from(oauthGrantsTable)
      .where(eq(oauthGrantsTable.userId, userId))
    await this.db.db
      .update(oauthTokensTable)
      .set({ dataKey: null })
      .where(inArray(oauthTokensTable.grantId, grants))
    await this.db.db
      .update(oauthAuthorizationCodesTable)
      .set({ dataKey: null })
      .where(eq(oauthAuthorizationCodesTable.userId, userId))
  }

  async hasKey(userId: string): Promise<boolean> {
    const [row] = await this.db.db
      .select({ id: userKeysTable.id })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))
    return !!row
  }

  async role(userId: string): Promise<string | null> {
    const [row] = await this.db.db
      .select({ role: usersTable.role })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    return row?.role ?? null
  }

  private async wrapper(
    userId: string,
    kind: Exclude<UserKeyWrapperKind, 'passkey'>,
  ): Promise<UserKeyWrapper | undefined> {
    const [row] = await this.db.db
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

  private async createKeys(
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

  /** Writes (or replaces) one wrapper of the data key. */
  private async putWrapper(
    tx: Executor,
    userId: string,
    dataKey: Buffer,
    secret:
      | { kind: 'password'; password: string }
      | { kind: 'recovery'; recoveryKey: Buffer }
      | { kind: 'passkey'; passkeyId: string; prfOutput: Buffer },
  ): Promise<void> {
    const salt = newSalt()
    let key: Buffer
    let kdf: string
    if (secret.kind === 'password') {
      key = await passwordKey(secret.password, salt)
      kdf = PASSWORD_KDF
    } else if (secret.kind === 'recovery') {
      key = recoveryKeyKey(secret.recoveryKey, salt)
      kdf = HKDF_KDF
    } else {
      key = passkeyKey(secret.prfOutput, salt)
      kdf = HKDF_KDF
    }
    const wrappedKey = wrap(key, dataKey, userId, secret.kind)
    const passkeyId = secret.kind === 'passkey' ? secret.passkeyId : null
    await tx
      .delete(userKeyWrappersTable)
      .where(
        passkeyId
          ? eq(userKeyWrappersTable.passkeyId, passkeyId)
          : and(
              eq(userKeyWrappersTable.userId, userId),
              eq(userKeyWrappersTable.kind, secret.kind),
            ),
      )
    await tx.insert(userKeyWrappersTable).values({
      userId,
      kind: secret.kind,
      passkeyId,
      salt,
      kdf,
      wrappedKey,
    })
  }
}
