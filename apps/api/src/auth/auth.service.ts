import { DEMO_EMAIL } from '#/database/demo/demo-data'
import { seedDefaultCategories } from '#/categories/seed-default-categories'
import { setOwner } from '#/database/owner-scope'
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import * as bcrypt from 'bcryptjs'
import * as crypto from 'node:crypto'
import { and, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { SecurityEvents } from '#/auth/security-events'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { describeDevice } from '#/auth/sessions/device'
import { oauthGrantsTable } from '#/auth/oauth/oauth.schema'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import {
  emailVerificationTokensTable,
  instanceClaimTable,
  passwordResetTokensTable,
  refreshTokensTable,
} from '#/auth/auth.schema'
import type { RefreshToken, RefreshTokenRevokeReason } from '#/auth/auth.schema'
import { EmailService } from '#/email/email.service'
import {
  InstanceFailureCounter,
  LOCK_AT_ATTEMPT,
  SignInLockout,
} from '#/auth/sign-in-lockout'
import { env } from '#/config/env'
import { recordSecuritySignal } from '#/monitoring/security-signals'
import {
  acceptedTerms,
  adminAddress,
  publicUserColumns,
  usersTable,
} from '#/user/user.schema'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AUTH_ERRORS,
  BCRYPT_SALT_ROUNDS,
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
  SESSION_MAX_LIFETIME_MS,
  SESSION_REFRESH_REUSE_GRACE_MS,
} from './auth.constants'
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
} from './dto/auth.dto'
import type { Edge } from '#/common/http/edge'

/** How a session (refresh-token family) started; shown in the sessions list. */
/** `demo`: the previews' demo sign-in (#608, `demo-sign-in.ts`). */
export type SessionSignInMethod =
  | 'password'
  | 'passkey'
  | 'sign_up'
  | 'demo'
  // An outside account, then the password (#896, #897, ADR 0012).
  | 'google'
  | 'apple'
  | 'microsoft'

/** What a sign-in records about its session (#217). */
export interface SessionSignIn {
  method: SessionSignInMethod
  /** The request's `User-Agent`; only `describeDevice(...)` of it is kept. */
  userAgent?: string
  /**
   * The edge the sign-in came through (`X-Capi-Edge`, #568): an admin gets
   * no session on the public one. Left out by sign-ups, which never make one.
   */
  edge?: Edge
  /**
   * The user's data key opened by this sign-in (ADR 0011 B1, #745): the
   * session keeps it wrapped by a secret of its cookie. None: a locked
   * session.
   */
  dataKey?: Buffer | null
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
 * Arbitrary, app-wide key for the Postgres advisory lock that serialises
 * sign-ups, so two concurrent registrations can't both see an empty `users`
 * table and create a second account.
 */
const REGISTRATION_LOCK_KEY = 4_242_001

/**
 * Compared against when the email is unknown, so a failed sign-in takes as
 * long whether or not the address is the owner's. Hashed once, lazily.
 */
let dummyPasswordHash: Promise<string> | undefined
const dummyHash = () =>
  (dummyPasswordHash ??= bcrypt.hash(
    crypto.randomBytes(16).toString('hex'),
    BCRYPT_SALT_ROUNDS,
  ))

/**
 * A password sign-in refused before any check (#565): the address waits after
 * too many attempts. 429 with `Retry-After` (set by the controller), the same
 * for a known and an unknown address.
 */
export class SignInWaitException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super(AUTH_ERRORS.TOO_MANY_ATTEMPTS, HttpStatus.TOO_MANY_REQUESTS)
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)
  /** Per-address attempts (#565, `sign-in-lockout.ts`). */
  lockout: SignInLockout
  private readonly instanceFailures = new InstanceFailureCounter((message) =>
    this.logger.warn(message),
  )

  constructor(
    // Explicit tokens: esbuild-based runners (tsx, used by the spec
    // generator) drop the reflected type next to a decorated parameter.
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(EmailService) private readonly email: EmailService,
    @Optional()
    @Inject(SecurityEvents)
    private readonly security?: SecurityEvents,
    @Optional()
    @Inject(UserKeysService)
    private readonly keys?: UserKeysService,
  ) {
    this.lockout = new SignInLockout(db, () => env.JWT_SECRET)
  }

  /**
   * Open sign-up only creates the first account (the owner's, with the
   * separate admin account beside it, #704), on an instance that never had
   * one. Afterwards `register` is rejected with 403: everyone
   * else comes in by an invitation (#546, `InvitationsService`), and deleting
   * every account doesn't reopen it (#547, `instance_claim`).
   */
  async isRegistrationOpen(
    executor: Pick<DatabaseService['db'], 'select'> = this.db.db,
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

  async register(dto: RegisterDto, userAgent?: string): Promise<SessionTokens> {
    // Cheap pre-check so a closed instance doesn't spend a bcrypt round.
    if (!(await this.isRegistrationOpen())) {
      throw new ForbiddenException(AUTH_ERRORS.REGISTRATION_CLOSED)
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS)
    const user = await this.db.db.transaction(async (tx) => {
      // Serialise concurrent sign-ups, then re-check under the lock.
      await tx.execute(
        sql`select pg_advisory_xact_lock(${REGISTRATION_LOCK_KEY})`,
      )
      if (!(await this.isRegistrationOpen(tx)))
        throw new ForbiddenException(AUTH_ERRORS.REGISTRATION_CLOSED)

      // Verified by the emailed link only (#567): no data before that, and
      // no shortcut when the server sends no email.
      const emailVerifiedAt = null
      const [created] = await tx
        .insert(usersTable)
        .values({
          email: dto.email,
          name: dto.name,
          passwordHash,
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
        email: adminAddress(dto.email),
        name: dto.name,
        passwordHash,
        role: 'admin',
        emailVerifiedAt,
        ...acceptedTerms(),
      })
      // The new owner starts with the default categories (ADR 0009: they
      // are per user, so the deploy seed has none to give before sign-up).
      await setOwner(tx, created.id)
      await seedDefaultCategories(tx, created.id)
      return created
    })

    // The account exists: a mailer down must not lose the session. The
    // waiting page sends the link again (« Renvoyer »).
    await this.sendVerificationEmail(user.id, user.email).catch(() =>
      this.logger.warn('Verification email not sent at sign-up'),
    )
    const dataKey = await this.keys?.openWithPassword(user, dto.password)
    return this.createSession(user.id, {
      method: 'sign_up',
      userAgent,
      dataKey,
    })
  }

  private async sendVerificationEmail(
    userId: string,
    email: string,
  ): Promise<void> {
    const token = crypto.randomBytes(32).toString('hex')
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
    const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS)

    await this.db.db.insert(emailVerificationTokensTable).values({
      userId,
      tokenHash,
      expiresAt,
    })

    const verifyUrl = `${env.APP_URL}/verify-email?token=${token}`
    await this.email.sendEmailVerification(email, verifyUrl)
  }

  async verifyEmail(token: string): Promise<void> {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
    const [record] = await this.db.db
      .select()
      .from(emailVerificationTokensTable)
      .where(
        and(
          eq(emailVerificationTokensTable.tokenHash, tokenHash),
          isNull(emailVerificationTokensTable.usedAt),
        ),
      )

    if (!record || record.expiresAt < new Date()) {
      throw new BadRequestException(AUTH_ERRORS.INVALID_VERIFICATION_LINK)
    }

    const now = new Date()
    const [user] = await this.db.db
      .update(usersTable)
      .set({ emailVerifiedAt: now })
      .where(eq(usersTable.id, record.userId))
      .returning({ email: usersTable.email, role: usersTable.role })
    // The owner's admin account (#704) is the plus address of the same
    // mailbox: one link proves both.
    if (user) {
      const sibling =
        user.role === 'admin'
          ? user.email.replace(/\+admin@(?=[^@]*$)/, '@')
          : adminAddress(user.email)
      await this.db.db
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
    await this.db.db
      .update(emailVerificationTokensTable)
      .set({ usedAt: now })
      .where(eq(emailVerificationTokensTable.id, record.id))
  }

  async resendVerification(userId: string): Promise<void> {
    const [user] = await this.db.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))

    if (!user) throw new UnauthorizedException(AUTH_ERRORS.USER_NOT_FOUND)
    if (user.emailVerifiedAt) {
      throw new BadRequestException(AUTH_ERRORS.EMAIL_ALREADY_VERIFIED)
    }

    await this.sendVerificationEmail(user.id, user.email)
  }

  /**
   * Password sign-in. Each attempt is counted per address before anything
   * else (#565): past the free attempts the address waits, then is locked,
   * and the refusal (429) reads the same whether or not it has an account.
   * Otherwise a wrong password and an unknown address take as long and get
   * the same 401.
   */
  async login(dto: LoginDto, userAgent?: string): Promise<SessionTokens> {
    const user = await this.checkPassword(dto)
    return this.createSession(user.id, {
      method: 'password',
      userAgent,
      dataKey: user.dataKey,
    })
  }

  /**
   * The password step alone (#566): the user when the password is right and
   * the account not suspended. The caller then asks the second step or
   * opens the session.
   */
  async checkPassword(
    dto: LoginDto,
  ): Promise<{ id: string; email: string; dataKey: Buffer | null }> {
    const verdict = await this.lockout.attempt(dto.email)
    if (!verdict.allowed) {
      throw new SignInWaitException(verdict.retryAfterSeconds)
    }

    const [user] = await this.db.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, dto.email))
    if (!user?.passwordHash) {
      // Same bcrypt cost as a wrong password: no hint the address is unknown.
      await bcrypt.compare(dto.password, await dummyHash())
      this.instanceFailures.record()
      recordSecuritySignal('sign_in_failed')
      if (verdict.attempt === LOCK_AT_ATTEMPT)
        recordSecuritySignal('sign_in_locked')
      throw new UnauthorizedException(AUTH_ERRORS.INVALID_CREDENTIALS)
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash)
    if (!valid) {
      this.instanceFailures.record()
      recordSecuritySignal('sign_in_failed')
      if (verdict.attempt === LOCK_AT_ATTEMPT) {
        recordSecuritySignal('sign_in_locked')
        this.tellOwnerLocked(user)
      }
      throw new UnauthorizedException(AUTH_ERRORS.INVALID_CREDENTIALS)
    }

    await this.lockout.clear(dto.email)
    // Told only after the right password, as `createSession` does.
    if (user.disabledAt)
      throw new UnauthorizedException(AUTH_ERRORS.ACCOUNT_SUSPENDED)
    // Opened (or made, on a first password sign-in) while the password is
    // here (#745): the second step, if any, carries it wrapped.
    const dataKey =
      (await this.keys?.openWithPassword(user, dto.password)) ?? null
    return { id: user.id, email: user.email, dataKey }
  }

  /**
   * The account's owner learns it was locked (#565), once per lock run, with
   * a reset link that unlocks it. Never awaited by the request: the answer
   * and its timing stay those of any wrong password. A failure logs one
   * line, without the address or the link.
   */
  private tellOwnerLocked(user: {
    id: string
    email: string
    status: string
  }): void {
    if (user.status === 'invited') return
    outsideOwnerScope(async () => {
      const resetUrl = await this.newResetLink(user.id)
      await this.email.sendSignInLocked(user.email, resetUrl)
    }).catch(() => {
      this.logger.warn('Sign-in lock email not sent')
    })
  }

  /**
   * The previews' demo sign-in (#608): a new session of the demo account,
   * `null` when the database has none. The caller checks
   * `demoSignInAllowed` first; nothing here reads a password.
   */
  async signInDemo(userAgent?: string): Promise<SessionTokens | null> {
    const [user] = await this.db.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, DEMO_EMAIL))
    if (!user) return null
    return this.createSession(user.id, { method: 'demo', userAgent })
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex')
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
          auth_time: Math.floor(authenticatedAt.getTime() / 1000),
        }
      : { sub: userId, sid: familyId }
    return this.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS })
  }

  /**
   * Persists a new refresh token in the given family and returns the token pair.
   * The token itself is random and returned to the caller; only its hash is
   * stored, so a database leak cannot be replayed. It expires after
   * `REFRESH_TOKEN_TTL_MS`, or at the family's absolute end when sooner.
   */
  private async issueRefreshToken(
    userId: string,
    family: {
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
    },
    sessionEndsAt: Date | null = null,
  ): Promise<SessionTokens> {
    const { familyId, authenticatedAt, signInMethod, device } = family
    const refreshToken = crypto.randomBytes(32).toString('hex')
    const ttlEnd = Date.now() + REFRESH_TOKEN_TTL_MS
    await this.db.db.insert(refreshTokensTable).values({
      userId,
      familyId,
      tokenHash: this.hashToken(refreshToken),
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
   * The admin account works on the tailnet only (ADR 0010 §1, #568): no
   * session opened or renewed for it through the public edge. The answer
   * comes after the right credentials only, like a suspended account's.
   */
  async refuseAdminOnPublicEdge(
    userId: string,
    edge: Edge | undefined,
  ): Promise<void> {
    if (edge !== 'public') return
    const [user] = await this.db.db
      .select({ role: usersTable.role })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1)
    if (user?.role === 'admin')
      throw new UnauthorizedException(AUTH_ERRORS.ADMIN_TAILNET_ONLY)
  }

  /**
   * Starts a brand-new session (fresh family) after a successful auth, password
   * or passkey alike: same cookies, rotation and reuse detection. The method
   * and a coarse device name are kept for the sessions list (#217).
   */
  async createSession(
    userId: string,
    { method, userAgent, edge, dataKey }: SessionSignIn,
  ): Promise<SessionTokens> {
    await this.refuseAdminOnPublicEdge(userId, edge)
    // A suspended account (#560) gets no session, whichever way it signed in
    // (the database refuses the token too). Otherwise the sign-in is dated
    // for the admin's list.
    const [signedIn] = await this.db.db
      .update(usersTable)
      .set({ lastSignInAt: new Date() })
      .where(and(eq(usersTable.id, userId), isNull(usersTable.disabledAt)))
      .returning({ id: usersTable.id })
    if (!signedIn)
      throw new UnauthorizedException(AUTH_ERRORS.ACCOUNT_SUSPENDED)
    const device = describeDevice(userAgent)
    const newDevice =
      this.security !== undefined &&
      (method === 'password' || method === 'passkey') &&
      (await this.isNewDevice(userId, device))
    const grant =
      dataKey && this.keys ? this.keys.sessionGrant(userId, dataKey) : null
    const tokens = await this.issueRefreshToken(userId, {
      familyId: crypto.randomUUID(),
      authenticatedAt: new Date(),
      signInMethod: method,
      device,
      sessionKey: grant?.stored ?? null,
    })
    if (newDevice) this.security?.emit(userId, { kind: 'new_sign_in', device })
    return { ...tokens, keySecret: grant?.secret ?? null }
  }

  /**
   * A sign-in from a device (its coarse name) none of the user's sessions
   * ever had (#726). The very first sign-in of an account is not new: the
   * account was just made on it.
   */
  private async isNewDevice(
    userId: string,
    device: string | null,
  ): Promise<boolean> {
    const [seen] = await this.db.db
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
  async rotateRefreshToken(
    token: string,
    now = new Date(),
    edge?: Edge,
  ): Promise<SessionTokens> {
    const tokenHash = this.hashToken(token)
    const [record] = await this.db.db
      .select()
      .from(refreshTokensTable)
      .where(eq(refreshTokensTable.tokenHash, tokenHash))

    if (!record) throw this.refused('unknown')
    if (record.expiresAt < now) throw this.refused('expired')
    // Left as it is: the admin's session goes on on its own host (#568).
    await this.refuseAdminOnPublicEdge(record.userId, edge)

    if (record.revokedAt) return this.rotateRevoked(record, now)

    const sessionEndsAt = await this.sessionEnd(record)
    if (sessionEndsAt && sessionEndsAt <= now) {
      await this.revokeFamily(record.familyId, 'lifetime')
      throw this.refused('lifetime')
    }

    // Atomic check-and-revoke: of two rotations racing with one token, the
    // loser finds it revoked and goes through `rotateRevoked`.
    const revoked = await this.db.db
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
      await this.db.db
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
    return this.issueRefreshToken(
      record.userId,
      { ...record, parentId: record.id },
      sessionEndsAt,
    )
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
      const sessionEndsAt = await this.sessionEnd(record)
      if (sessionEndsAt && sessionEndsAt <= now) {
        await this.revokeFamily(record.familyId, 'lifetime')
        throw this.refused('lifetime')
      }
      // The revoked token lost its wrapped data key (#745): its unused
      // successor still holds it.
      const [successor] = await this.db.db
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
      const tokens = await this.issueRefreshToken(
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
        this.logger.log('Session refresh: rotated token retried in grace')
        return tokens
      }
      await this.db.db
        .update(refreshTokensTable)
        .set({ revokedAt: now, revokedReason: 'superseded' })
        .where(
          eq(refreshTokensTable.tokenHash, this.hashToken(tokens.refreshToken)),
        )
    }

    const burned = await this.revokeFamily(record.familyId, 'reuse')
    // Nothing left to burn: the session had already ended another way.
    throw this.refused(burned > 0 ? 'reuse' : 'revoked')
  }

  /** Whether no successor of the token has been renewed or revoked. */
  private async successorsUnused(tokenId: string): Promise<boolean> {
    const [used] = await this.db.db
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
    this.logger.warn(`Session refresh refused: ${reason}`)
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
      const [family] = await this.db.db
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
    const revoked = await this.db.db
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
      this.logger.log(`Session ended: ${reason}`)
    }
    return revoked.length
  }

  /** Logout: revoke the session behind the presented refresh token, if any. */
  async revokeSession(token: string | undefined): Promise<void> {
    if (!token) return
    const [record] = await this.db.db
      .select({ familyId: refreshTokensTable.familyId })
      .from(refreshTokensTable)
      .where(eq(refreshTokensTable.tokenHash, this.hashToken(token)))
    if (record) await this.revokeFamily(record.familyId, 'logout')
  }

  async getUser(userId: string) {
    // Never the password hash: this row is returned by `GET /api/auth/me`.
    const [user] = await this.db.db
      .select(publicUserColumns)
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    return user
  }

  /**
   * « Mot de passe oublié » without telling whether the address has an
   * account (#733): the lookup, the token and the email run after the
   * answer, never awaited by the request, so a known and an unknown address
   * answer alike and at once. A failure logs one line, without the address
   * or the link.
   */
  requestPasswordReset(dto: ForgotPasswordDto): void {
    outsideOwnerScope(() => this.forgotPassword(dto)).catch(() => {
      // The error may quote the address or the link.
      this.logger.warn('Password reset email not sent')
    })
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const [user] = await this.db.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, dto.email))

    // An invited user has no account to recover yet (#546): their link is
    // the invitation. A passkey-only account (an invitation finished with
    // Face ID) may set its first password this way.
    if (!user || user.status === 'invited') return

    const resetUrl = await this.newResetLink(user.id)
    await this.email.sendPasswordReset(user.email, resetUrl)
  }

  /** A new reset link for `userId`; only the latest one works. */
  private async newResetLink(userId: string): Promise<string> {
    // Only the latest link works: earlier unused ones are spent.
    await this.spendResetTokens(userId, new Date())

    const token = crypto.randomBytes(32).toString('hex')
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS)

    await this.db.db.insert(passwordResetTokensTable).values({
      userId,
      tokenHash,
      expiresAt,
    })

    return `${env.APP_URL}/reset-password?token=${token}`
  }

  /**
   * Sets a new password from an emailed link. Every session (refresh-token
   * family) is ended: a reset after a compromise must lock the attacker out.
   * Access tokens too when asked. All pending links are spent.
   */
  async resetPassword(
    token: string,
    password: string,
    {
      revokeAccessTokens = false,
      recoveryKey,
      loseEncryptedText,
    }: {
      revokeAccessTokens?: boolean
      /** Gives the data key back (#745); else it is made anew. */
      recoveryKey?: string
      /** The user was told the encrypted text is lost without it. */
      loseEncryptedText?: boolean
    } = {},
  ): Promise<void> {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
    const [record] = await this.db.db
      .select()
      .from(passwordResetTokensTable)
      .where(
        and(
          eq(passwordResetTokensTable.tokenHash, tokenHash),
          isNull(passwordResetTokensTable.usedAt),
        ),
      )

    if (!record || record.expiresAt < new Date()) {
      throw new BadRequestException(AUTH_ERRORS.INVALID_RESET_TOKEN)
    }

    // Before anything happens (#745): a wrong recovery key, or none without
    // the user's consent to lose the encrypted text, leaves the link usable.
    const dataKey =
      (await this.keys?.beforeReset(record.userId, {
        recoveryKey,
        loseEncryptedText,
      })) ?? null

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS)
    const now = new Date()
    // Spend the link first: a concurrent use of the same link loses.
    const [spent] = await this.db.db
      .update(passwordResetTokensTable)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokensTable.id, record.id),
          isNull(passwordResetTokensTable.usedAt),
        ),
      )
      .returning({ id: passwordResetTokensTable.id })
    if (!spent) throw new BadRequestException(AUTH_ERRORS.INVALID_RESET_TOKEN)

    const [user] = await this.db.db
      .update(usersTable)
      .set({ passwordHash })
      .where(eq(usersTable.id, record.userId))
      .returning({
        id: usersTable.id,
        role: usersTable.role,
        email: usersTable.email,
      })
    // A new password from a link unlocks password sign-in (#565).
    if (user) await this.lockout.clear(user.email)
    await this.endSessionsAfterPasswordChange(record.userId, now, {
      keepFamilyId: null,
      revokeAccessTokens,
    })
    if (user) await this.keys?.afterReset(user, password, dataKey)
    this.security?.emit(record.userId, { kind: 'password_changed' })
  }

  /**
   * The signed-in user's password, typed again (changing it, opening the data
   * key): whether it is right. Counted by the same per-address lockout as
   * sign-in (#565, #827), so a stolen session can't guess it outside the
   * lockout: a waiting address gets {@link SignInWaitException} (429) before
   * any check, a wrong one counts, a right one clears the counter. The
   * callers are outside the owner's transaction (`@WithoutOwnerScope`): a
   * refusal must not roll the counted attempt back.
   */
  async checkCurrentPassword(
    userId: string,
    password: string,
  ): Promise<boolean> {
    const [user] = await this.db.db
      .select({
        id: usersTable.id,
        email: usersTable.email,
        status: usersTable.status,
        passwordHash: usersTable.passwordHash,
      })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!user) throw new UnauthorizedException(AUTH_ERRORS.USER_NOT_FOUND)
    // No password to guess (passkeys only): nothing to count.
    if (!user.passwordHash) return false

    const verdict = await this.lockout.attempt(user.email)
    if (!verdict.allowed) {
      throw new SignInWaitException(verdict.retryAfterSeconds)
    }
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      this.instanceFailures.record()
      recordSecuritySignal('sign_in_failed')
      if (verdict.attempt === LOCK_AT_ATTEMPT) {
        recordSecuritySignal('sign_in_locked')
        this.tellOwnerLocked(user)
      }
      return false
    }
    await this.lockout.clear(user.email)
    return true
  }

  /**
   * Changes the password of the signed-in owner (fresh session required by
   * the route). The current password must match. Every other session is
   * ended; the one making the change (its refresh token) stays signed in.
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    currentRefreshToken: string | undefined,
    /** This session's data key (#745), when the current password has no wrapper. */
    sessionDataKey: Buffer | null = null,
  ): Promise<void> {
    if (!(await this.checkCurrentPassword(userId, dto.currentPassword))) {
      throw new BadRequestException(AUTH_ERRORS.WRONG_CURRENT_PASSWORD)
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(AUTH_ERRORS.SAME_PASSWORD)
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_SALT_ROUNDS)
    const now = new Date()
    await this.db.db
      .update(usersTable)
      .set({ passwordHash })
      .where(eq(usersTable.id, userId))
    await this.keys?.changePassword(
      userId,
      dto.currentPassword,
      dto.newPassword,
      sessionDataKey,
    )
    await this.endSessionsAfterPasswordChange(userId, now, {
      keepFamilyId: await this.liveFamilyOf(userId, currentRefreshToken),
      revokeAccessTokens: dto.revokeAccessTokens ?? false,
    })
    this.security?.emit(userId, { kind: 'password_changed' })
  }

  /** The family of a refresh token still usable by this user, if any. */
  private async liveFamilyOf(
    userId: string,
    token: string | undefined,
  ): Promise<string | null> {
    if (!token) return null
    const [record] = await this.db.db
      .select({ familyId: refreshTokensTable.familyId })
      .from(refreshTokensTable)
      .where(
        and(
          eq(refreshTokensTable.tokenHash, this.hashToken(token)),
          eq(refreshTokensTable.userId, userId),
          isNull(refreshTokensTable.revokedAt),
        ),
      )
    return record?.familyId ?? null
  }

  /**
   * After a reset or a change: revokes every refresh-token family of the
   * user but `keepFamilyId`, spends pending reset links and, when asked,
   * revokes the personal access tokens and the remote MCP connections (OAuth
   * grants, #78, whose tokens die with them). The access JWTs of the ended
   * sessions are refused at once by `JwtGuard` (their `sid`, #829).
   */
  private async endSessionsAfterPasswordChange(
    userId: string,
    now: Date,
    {
      keepFamilyId,
      revokeAccessTokens,
    }: { keepFamilyId: string | null; revokeAccessTokens: boolean },
  ): Promise<void> {
    const ended = await this.db.db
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
    if (families > 0) this.logger.log(`Sessions ended: password (${families})`)
    await this.spendResetTokens(userId, now)
    if (revokeAccessTokens) {
      await this.db.db
        .update(personalAccessTokensTable)
        .set({ revokedAt: now })
        .where(
          and(
            eq(personalAccessTokensTable.userId, userId),
            isNull(personalAccessTokensTable.revokedAt),
          ),
        )
      await this.db.db
        .update(oauthGrantsTable)
        .set({ revokedAt: now })
        .where(
          and(
            eq(oauthGrantsTable.userId, userId),
            isNull(oauthGrantsTable.revokedAt),
          ),
        )
    }
  }

  /** Marks every unused reset link of the user as used. */
  private async spendResetTokens(userId: string, now: Date): Promise<void> {
    await this.db.db
      .update(passwordResetTokensTable)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokensTable.userId, userId),
          isNull(passwordResetTokensTable.usedAt),
        ),
      )
  }
}
