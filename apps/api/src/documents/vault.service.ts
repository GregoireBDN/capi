import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { refreshTokensTable } from '#/auth/auth.schema'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { readKeyCookie, readRefreshCookie } from '#/auth/session-cookies'
import { unwrap, UnwrapError } from '#/common/encryption/user-keys'
import { DatabaseService } from '#/database/database.service'
import type { OpenKeys } from './document-crypto'

/** The vault closes after 5 minutes without a use (#789). */
export const VAULT_IDLE_MS = 5 * 60 * 1000

export const VAULT_ERRORS = {
  /** The vault is closed for this session: unlock it first (423). */
  LOCKED: 'Vault locked',
  /** The session does not hold the data key: unlock the key first (423). */
  KEY_LOCKED: 'Data key locked',
  /** The user has no data key yet (made at their next password sign-in). */
  NO_KEY: 'No data key',
} as const

export const locked = (message: string) =>
  new HttpException(message, HttpStatus.LOCKED)

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex')

/** What a session's keys allow: filing (the public key) and reading. */
export interface SessionKeys {
  userId: string
  /** The data key, when this session holds it. */
  dataKey: Buffer | null
  /** The user's public key, to file without the data key. */
  publicKey: string | null
}

/**
 * The document vault's lock (#789): open for one session only, after a
 * fresh authentication, for 5 minutes after its last use, and closed by
 * its sign-out (the database clears `vault_open_until` when the refresh
 * token is revoked). Opening needs the session's data key (#745): without
 * it nothing in the vault can be read, whatever the lock says.
 */
@Injectable()
export class VaultService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(UserKeysService) private readonly keys: UserKeysService,
  ) {}

  /** The session's data key (or null) and the user's public key. */
  async sessionKeys(userId: string, req: FastifyRequest): Promise<SessionKeys> {
    const dataKey = await this.keys.sessionDataKey(
      userId,
      readRefreshCookie(req),
      readKeyCookie(req),
    )
    const [row] = await this.db.db
      .select({ publicKey: userKeysTable.publicKey })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))
    return { userId, dataKey, publicKey: row?.publicKey ?? null }
  }

  /**
   * The user's public key alone, for an access token (#794): it files
   * sealed, never with the data key, so nothing it holds opens the vault.
   */
  async publicKeyOnly(userId: string): Promise<SessionKeys> {
    const [row] = await this.db.db
      .select({ publicKey: userKeysTable.publicKey })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))
    return { userId, dataKey: null, publicKey: row?.publicKey ?? null }
  }

  private liveToken(userId: string, req: FastifyRequest) {
    const token = readRefreshCookie(req)
    if (!token) return null
    return and(
      eq(refreshTokensTable.tokenHash, hashToken(token)),
      eq(refreshTokensTable.userId, userId),
      isNull(refreshTokensTable.revokedAt),
    )
  }

  /** Until when this session's vault is open, or null when it is closed. */
  async openUntil(
    userId: string,
    req: FastifyRequest,
    now = new Date(),
  ): Promise<Date | null> {
    const where = this.liveToken(userId, req)
    if (!where) return null
    const [row] = await this.db.db
      .select({ until: refreshTokensTable.vaultOpenUntil })
      .from(refreshTokensTable)
      .where(and(where, gt(refreshTokensTable.vaultOpenUntil, now)))
    return row?.until ?? null
  }

  /**
   * Opens the vault for this session (the route checks the authentication
   * is fresh). 423 when the session does not hold the data key.
   */
  async unlock(
    userId: string,
    req: FastifyRequest,
    now = new Date(),
  ): Promise<{ keys: OpenKeys; openUntil: Date }> {
    const keys = await this.openKeysOf(userId, req)
    const where = this.liveToken(userId, req)
    const until = new Date(now.getTime() + VAULT_IDLE_MS)
    const updated = where
      ? await this.db.db
          .update(refreshTokensTable)
          .set({ vaultOpenUntil: until })
          .where(where)
          .returning({ id: refreshTokensTable.id })
      : []
    if (updated.length === 0) throw locked(VAULT_ERRORS.KEY_LOCKED)
    return { keys, openUntil: until }
  }

  async lock(userId: string, req: FastifyRequest): Promise<void> {
    const where = this.liveToken(userId, req)
    if (!where) return
    await this.db.db
      .update(refreshTokensTable)
      .set({ vaultOpenUntil: null })
      .where(where)
  }

  /**
   * The keys that read the vault, for a session whose vault is open: its
   * use pushes the closing time back. 423 otherwise.
   */
  async use(
    userId: string,
    req: FastifyRequest,
    now = new Date(),
  ): Promise<OpenKeys> {
    const where = this.liveToken(userId, req)
    if (!where) throw locked(VAULT_ERRORS.LOCKED)
    const updated = await this.db.db
      .update(refreshTokensTable)
      .set({ vaultOpenUntil: new Date(now.getTime() + VAULT_IDLE_MS) })
      .where(and(where, gt(refreshTokensTable.vaultOpenUntil, now)))
      .returning({ id: refreshTokensTable.id })
    if (updated.length === 0) throw locked(VAULT_ERRORS.LOCKED)
    return this.openKeysOf(userId, req)
  }

  /** The data key, private and public keys of this session; 423 without. */
  private async openKeysOf(
    userId: string,
    req: FastifyRequest,
  ): Promise<OpenKeys> {
    const dataKey = await this.keys.sessionDataKey(
      userId,
      readRefreshCookie(req),
      readKeyCookie(req),
    )
    if (!dataKey) {
      const hasKey = await this.keys.hasKey(userId)
      throw locked(hasKey ? VAULT_ERRORS.KEY_LOCKED : VAULT_ERRORS.NO_KEY)
    }
    const [row] = await this.db.db
      .select({
        publicKey: userKeysTable.publicKey,
        wrappedPrivateKey: userKeysTable.wrappedPrivateKey,
      })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))
    if (!row) throw locked(VAULT_ERRORS.NO_KEY)
    let privateKey: Buffer
    try {
      privateKey = unwrap(dataKey, row.wrappedPrivateKey, userId, 'private-key')
    } catch (error) {
      if (error instanceof UnwrapError) throw locked(VAULT_ERRORS.KEY_LOCKED)
      throw error
    }
    return { dataKey, privateKey, publicKey: row.publicKey }
  }
}
