import { type Logger, UnauthorizedException } from '@nestjs/common'
import type { JwtService } from '@nestjs/jwt'
import * as crypto from 'node:crypto'
import { and, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { refreshTokensTable } from '#/auth/auth.schema'
import type { RefreshToken, RefreshTokenRevokeReason } from '#/auth/auth.schema'
import type { DatabaseService } from '#/database/database.service'
import type { Door } from '#/common/http/door'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AUTH_ERRORS,
  REFRESH_TOKEN_TTL_MS,
  SESSION_MAX_LIFETIME_MS,
  SESSION_REFRESH_REUSE_GRACE_MS,
} from './auth.constants'
import { SECOND_MS } from '#/common/durations'

/** How a session (refresh-token family) started; shown in the sessions list. */
/** `demo`: the previews' demo sign-in (#608, `demo-sign-in.ts`). */
export type SessionSignInMethod =
  | 'password'
  | 'passkey'
  | 'sign_up'
  | 'demo'
  // Google, then the password (#896, ADR 0012).
  | 'google'

/** A freshly minted access token + refresh token pair for one session. */
export interface SessionTokens {
  accessToken: string
  refreshToken: string
  /**
   * The secret of the data key cookie (#745): a string for a sign-in that
   * opened the key, null for one that did not (the cookie is cleared),
   * absent for a refresh (the cookie stays).
   */
  keySecret?: string | null
}

/**
 * Why a session refresh was refused, logged without anything else (#292):
 * unknown or expired token, family ended by reuse detection or by its
 * absolute lifetime, or a token revoked earlier (logout, sessions list,
 * password change, family already burned).
 */
type SessionRefreshRefusal =
  | 'unknown'
  | 'expired'
  | 'reuse'
  | 'lifetime'
  | 'revoked'

/** The family a new refresh token joins. */
export interface TokenFamily {
  familyId: string
  authenticatedAt: Date | null
  signInMethod: SessionSignInMethod | null
  device: string | null
  /** The token this one renews; none for a sign-in. */
  parentId?: string | null
  /** The wrapped data key of the session (#745), copied on rotation. */
  sessionKey?: string | null
  /** Until when the session's vault is open (#789), copied on rotation. */
  vaultOpenUntil?: Date | null
}

export interface RefreshTokensDeps {
  db: DatabaseService
  jwt: JwtService
  /** The auth service's logger (reasons and counts only). */
  logger: Logger
  /** Refuses the admin account off its own site (#568, #1764). */
  refuseAdmin: (userId: string, door: Door | undefined) => Promise<void>
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

/**
 * The refresh tokens of the sessions: issuing, rotation with reuse
 * detection and its grace (#292), ends (#973: split out of
 * `auth.service.ts`).
 */
export class RefreshTokens {
  constructor(private readonly deps: RefreshTokensDeps) {}

  private get db() {
    return this.deps.db.db
  }

  /**
   * `auth_time` (seconds) is when the user last signed in with a password or a
   * passkey; routes that need a fresh session read it (see `JwtGuard`).
   * `sid` is the session (the refresh-token family): once the session ends
   * (logout, sessions list, password reset or change, revoke-all…), `JwtGuard`
   * refuses the access JWTs it issued at once (#829), not when they expire.
   */
  private signAccessToken(
    userId: string,
    authenticatedAt: Date | null,
    familyId: string,
  ): string {
    const payload = authenticatedAt
      ? {
          sub: userId,
          sid: familyId,
          auth_time: Math.floor(authenticatedAt.getTime() / SECOND_MS),
        }
      : { sub: userId, sid: familyId }
    return this.deps.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS })
  }

  /**
   * Persists a new refresh token in the given family and returns the token pair.
   * The token itself is random and returned to the caller; only its hash is
   * stored, so a database leak cannot be replayed. It expires after
   * `REFRESH_TOKEN_TTL_MS`, or at the family's absolute end when sooner.
   */
  async issue(
    userId: string,
    family: TokenFamily,
    sessionEndsAt: Date | null = null,
  ): Promise<SessionTokens> {
    const { familyId, authenticatedAt, signInMethod, device } = family
    const refreshToken = crypto.randomBytes(32).toString('hex')
    const ttlEnd = Date.now() + REFRESH_TOKEN_TTL_MS
    await this.db.insert(refreshTokensTable).values({
      userId,
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(
        sessionEndsAt ? Math.min(ttlEnd, sessionEndsAt.getTime()) : ttlEnd,
      ),
      authenticatedAt,
      signInMethod,
      device,
      parentId: family.parentId ?? null,
      sessionKey: family.sessionKey ?? null,
      vaultOpenUntil: family.vaultOpenUntil ?? null,
    })
    return {
      accessToken: this.signAccessToken(userId, authenticatedAt, familyId),
      refreshToken,
    }
  }

  /**
   * A sign-in from a device (its coarse name) none of the user's sessions
   * ever had (#726). The very first sign-in of an account is not new: the
   * account was just made on it.
   */
  async isNewDevice(userId: string, device: string | null): Promise<boolean> {
    const [seen] = await this.db
      .select({
        any: sql<boolean>`count(*) > 0`,
        same: sql<boolean>`count(*) filter (where ${refreshTokensTable.device} is not distinct from ${device}::varchar) > 0`,
      })
      .from(refreshTokensTable)
      .where(eq(refreshTokensTable.userId, userId))
    return !!seen?.any && !seen.same
  }

  /**
   * Rotates a refresh token: validates it, revokes it, and issues a new token in
   * the same family. Presenting an already-revoked token is treated as reuse —
   * the entire family is revoked so a stolen token cannot be traded for a
   * fresh session. The revocation is conditional (`revoked_at IS NULL`), so of
   * two rotations racing with the same token only one revokes it. A family
   * past `SESSION_MAX_LIFETIME_MS` since its sign-in is ended.
   *
   * Grace (#292): a token rotated less than `SESSION_REFRESH_REUSE_GRACE_MS`
   * ago whose successors were never used is presented again when the response
   * carrying them was lost (or two refreshes raced). It gets one more
   * successor instead of burning the family; the successors are siblings, and
   * renewing one drops the others (`superseded`), so the browser ends up with
   * a single usable branch and a later use of a dropped one is reuse.
   *
   * Every refusal is logged with its reason only (never a token, id or user).
   */
  async rotate(token: string, now: Date, door?: Door): Promise<SessionTokens> {
    const [record] = await this.db
      .select()
      .from(refreshTokensTable)
      .where(eq(refreshTokensTable.tokenHash, hashToken(token)))

    if (!record) throw this.refused('unknown')
    if (record.expiresAt < now) throw this.refused('expired')
    // Left as it is: the admin's session goes on on its own host (#568).
    await this.deps.refuseAdmin(record.userId, door)

    if (record.revokedAt) return this.rotateRevoked(record, now)

    const sessionEndsAt = await this.liveSessionEnd(record, now)

    // Atomic check-and-revoke: of two rotations racing with one token, the
    // loser finds it revoked and goes through `rotateRevoked`.
    const revoked = await this.db
      .update(refreshTokensTable)
      .set({ revokedAt: now, revokedReason: 'rotated' })
      .where(
        and(
          eq(refreshTokensTable.id, record.id),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
      .returning({ id: refreshTokensTable.id })
    if (revoked.length === 0) {
      return this.rotateRevoked(
        { ...record, revokedAt: now, revokedReason: 'rotated' },
        now,
      )
    }

    // This branch is the one in use: its unused siblings (successors handed
    // out in the grace whose response the browser didn't keep) are dropped.
    if (record.parentId) {
      await this.db
        .update(refreshTokensTable)
        .set({ revokedAt: now, revokedReason: 'superseded' })
        .where(
          and(
            eq(refreshTokensTable.parentId, record.parentId),
            ne(refreshTokensTable.id, record.id),
            isNull(refreshTokensTable.revokedAt),
          ),
        )
    }

    // Renewing the access token is not a new sign-in: keep the family's time.
    return this.issue(
      record.userId,
      { ...record, parentId: record.id },
      sessionEndsAt,
    )
  }

  /** The family's end, after ending it when it is past (refused). */
  private async liveSessionEnd(
    record: RefreshToken,
    now: Date,
  ): Promise<Date | null> {
    const sessionEndsAt = await this.sessionEnd(record)
    if (sessionEndsAt && sessionEndsAt <= now) {
      await this.revokeFamily(record.familyId, 'lifetime')
      throw this.refused('lifetime')
    }
    return sessionEndsAt
  }

  /**
   * A revoked token presented again: a retry within the grace, or reuse
   * (burns the family), or a session already ended (logout, lifetime...).
   */
  private async rotateRevoked(
    record: RefreshToken,
    now: Date,
  ): Promise<SessionTokens> {
    const rotated =
      record.revokedReason === 'rotated' ||
      record.revokedReason === 'superseded' ||
      // Rows revoked before #292 carry no reason: treated as before.
      record.revokedReason === null
    if (!rotated) throw this.refused('revoked')

    if (
      record.revokedReason === 'rotated' &&
      record.revokedAt &&
      now.getTime() - record.revokedAt.getTime() <
        SESSION_REFRESH_REUSE_GRACE_MS &&
      (await this.successorsUnused(record.id))
    ) {
      const tokens = await this.retryInGrace(record, now)
      if (tokens) return tokens
    }

    const burned = await this.revokeFamily(record.familyId, 'reuse')
    // Nothing left to burn: the session had already ended another way.
    throw this.refused(burned > 0 ? 'reuse' : 'revoked')
  }

  /**
   * One more successor for a token retried in the grace; null when a
   * successor was renewed meanwhile (the retry is reuse after all).
   */
  private async retryInGrace(
    record: RefreshToken,
    now: Date,
  ): Promise<SessionTokens | null> {
    const sessionEndsAt = await this.liveSessionEnd(record, now)
    // The revoked token lost its wrapped data key (#745): its unused
    // successor still holds it.
    const [successor] = await this.db
      .select({
        sessionKey: refreshTokensTable.sessionKey,
        vaultOpenUntil: refreshTokensTable.vaultOpenUntil,
      })
      .from(refreshTokensTable)
      .where(
        and(
          eq(refreshTokensTable.parentId, record.id),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
      .limit(1)
    const tokens = await this.issue(
      record.userId,
      {
        ...record,
        parentId: record.id,
        sessionKey: successor?.sessionKey ?? null,
        vaultOpenUntil: successor?.vaultOpenUntil ?? null,
      },
      sessionEndsAt,
    )
    // A successor renewed while this one was issued would make it a
    // parallel branch: drop it and count the retry as reuse after all.
    if (await this.successorsUnused(record.id)) {
      this.deps.logger.log('Session refresh: rotated token retried in grace')
      return tokens
    }
    await this.db
      .update(refreshTokensTable)
      .set({ revokedAt: now, revokedReason: 'superseded' })
      .where(eq(refreshTokensTable.tokenHash, hashToken(tokens.refreshToken)))
    return null
  }

  /** Whether no successor of the token has been renewed or revoked. */
  private async successorsUnused(tokenId: string): Promise<boolean> {
    const [used] = await this.db
      .select({ id: refreshTokensTable.id })
      .from(refreshTokensTable)
      .where(
        and(
          eq(refreshTokensTable.parentId, tokenId),
          isNotNull(refreshTokensTable.revokedAt),
          ne(refreshTokensTable.revokedReason, 'superseded'),
        ),
      )
      .limit(1)
    return !used
  }

  /** Logs why a refresh was refused (the reason only) and builds the 401. */
  private refused(reason: SessionRefreshRefusal): UnauthorizedException {
    this.deps.logger.warn(`Session refresh refused: ${reason}`)
    return new UnauthorizedException(AUTH_ERRORS.INVALID_REFRESH_TOKEN)
  }

  /**
   * When the family can no longer be renewed: its sign-in time plus the
   * absolute lifetime. Families from before `authenticated_at` count from
   * their first token. Null when neither is known.
   */
  private async sessionEnd(record: {
    familyId: string
    authenticatedAt: Date | null
  }): Promise<Date | null> {
    let start = record.authenticatedAt
    if (!start) {
      const [family] = await this.db
        .select({
          startedAt: sql<Date>`min(${refreshTokensTable.createdAt})`.mapWith(
            refreshTokensTable.createdAt,
          ),
        })
        .from(refreshTokensTable)
        .where(eq(refreshTokensTable.familyId, record.familyId))
      start = family?.startedAt instanceof Date ? family.startedAt : null
    }
    return start ? new Date(start.getTime() + SESSION_MAX_LIFETIME_MS) : null
  }

  /** Revokes the family's live tokens; returns how many were still live. */
  private async revokeFamily(
    familyId: string,
    reason: RefreshTokenRevokeReason,
  ): Promise<number> {
    const revoked = await this.db
      .update(refreshTokensTable)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(
        and(
          eq(refreshTokensTable.familyId, familyId),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
      .returning({ id: refreshTokensTable.id })
    if (revoked.length > 0 && reason !== 'reuse' && reason !== 'lifetime') {
      this.deps.logger.log(`Session ended: ${reason}`)
    }
    return revoked.length
  }

  /** Logout: revoke the session behind the presented refresh token, if any. */
  async revokeSession(token: string | undefined): Promise<void> {
    if (!token) return
    const [record] = await this.db
      .select({ familyId: refreshTokensTable.familyId })
      .from(refreshTokensTable)
      .where(eq(refreshTokensTable.tokenHash, hashToken(token)))
    if (record) await this.revokeFamily(record.familyId, 'logout')
  }

  /** The family of a refresh token still usable by this user, if any. */
  async liveFamilyOf(
    userId: string,
    token: string | undefined,
  ): Promise<string | null> {
    if (!token) return null
    const [record] = await this.db
      .select({ familyId: refreshTokensTable.familyId })
      .from(refreshTokensTable)
      .where(
        and(
          eq(refreshTokensTable.tokenHash, hashToken(token)),
          eq(refreshTokensTable.userId, userId),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
    return record?.familyId ?? null
  }
}
