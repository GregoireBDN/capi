import { DEMO_EMAIL } from '#/database/demo/demo-data'
import { seedDefaultCategories } from '#/database/default-categories/seed-default-categories'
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
import { and, eq, isNull } from 'drizzle-orm'
import { SecurityEvents } from '#/auth/security-events'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { describeDevice } from '#/auth/sessions/device'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { EmailService } from '#/email/email.service'
import {
  InstanceFailureCounter,
  LOCK_AT_ATTEMPT,
  SignInLockout,
} from '#/auth/sign-in-lockout'
import { env } from '#/config/env'
import { recordSecuritySignal } from '#/monitoring'
import { publicUserColumns, usersTable } from '#/database/schema'
import { AUTH_ERRORS, BCRYPT_SALT_ROUNDS } from './auth.constants'
import { sendVerificationEmail, verifyEmail } from './email-verification'
import {
  endSessionsAfterPasswordChange,
  newResetLink,
  type PasswordChangeEnd,
  resetLinkOf,
  spendResetLink,
} from './password-links'
import {
  insertOwnerAccounts,
  lockRegistration,
  registrationOpen,
} from './registration'
import {
  RefreshTokens,
  type SessionSignInMethod,
  type SessionTokens,
} from './refresh-tokens'
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
} from './dto/auth.dto'
import type { Edge } from '#/common/http/edge'

export type { SessionTokens } from './refresh-tokens'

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
  /** The sessions' refresh tokens (issue, rotation, ends). */
  private readonly refreshTokens: RefreshTokens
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
    this.refreshTokens = new RefreshTokens({
      db,
      jwt,
      logger: this.logger,
      refuseAdmin: (userId, edge) => this.refuseAdminOnPublicEdge(userId, edge),
    })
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
    return registrationOpen(executor)
  }

  async register(dto: RegisterDto, userAgent?: string): Promise<SessionTokens> {
    // Cheap pre-check so a closed instance doesn't spend a bcrypt round.
    if (!(await this.isRegistrationOpen())) {
      throw new ForbiddenException(AUTH_ERRORS.REGISTRATION_CLOSED)
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS)
    const user = await this.db.db.transaction(async (tx) => {
      // Serialise concurrent sign-ups, then re-check under the lock.
      await lockRegistration(tx)
      if (!(await this.isRegistrationOpen(tx)))
        throw new ForbiddenException(AUTH_ERRORS.REGISTRATION_CLOSED)

      const created = await insertOwnerAccounts(tx, {
        email: dto.email,
        name: dto.name,
        passwordHash,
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

  verifyEmail(token: string): Promise<void> {
    return verifyEmail(this.db.db, token)
  }

  private sendVerificationEmail(userId: string, email: string): Promise<void> {
    return sendVerificationEmail(
      { db: this.db.db, email: this.email },
      userId,
      email,
    )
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
      this.countFailure(verdict.attempt, null)
      throw new UnauthorizedException(AUTH_ERRORS.INVALID_CREDENTIALS)
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash)
    if (!valid) {
      this.countFailure(verdict.attempt, user)
      this.security?.signInFailed(user.id, 'password')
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
   * A wrong password (or unknown address, `user` null): counted for the
   * instance and the monitoring; the attempt that locks the address tells
   * its owner.
   */
  private countFailure(
    attempt: number,
    user: { id: string; email: string; status: string } | null,
  ): void {
    this.instanceFailures.record()
    recordSecuritySignal('sign_in_failed')
    if (attempt !== LOCK_AT_ATTEMPT) return
    recordSecuritySignal('sign_in_locked')
    if (user) this.tellOwnerLocked(user)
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
      const resetUrl = await newResetLink(this.db.db, user.id)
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
      (await this.refreshTokens.isNewDevice(userId, device))
    const grant =
      dataKey && this.keys ? this.keys.sessionGrant(userId, dataKey) : null
    const tokens = await this.refreshTokens.issue(userId, {
      familyId: crypto.randomUUID(),
      authenticatedAt: new Date(),
      signInMethod: method,
      device,
      sessionKey: grant?.stored ?? null,
    })
    if (newDevice) this.security?.emit(userId, { kind: 'new_sign_in', device })
    return { ...tokens, keySecret: grant?.secret ?? null }
  }

  /** Renews a session (`RefreshTokens.rotate`: reuse detection, grace). */
  rotateRefreshToken(
    token: string,
    now = new Date(),
    edge?: Edge,
  ): Promise<SessionTokens> {
    return this.refreshTokens.rotate(token, now, edge)
  }

  /** Logout: revoke the session behind the presented refresh token, if any. */
  revokeSession(token: string | undefined): Promise<void> {
    return this.refreshTokens.revokeSession(token)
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

    const resetUrl = await newResetLink(this.db.db, user.id)
    await this.email.sendPasswordReset(user.email, resetUrl)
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
    const record = await resetLinkOf(this.db.db, token)

    // Before anything happens (#745): a wrong recovery key, or none without
    // the user's consent to lose the encrypted text, leaves the link usable.
    const dataKey =
      (await this.keys?.beforeReset(record.userId, {
        recoveryKey,
        loseEncryptedText,
      })) ?? null

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS)
    const now = new Date()
    await spendResetLink(this.db.db, record.id, now)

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
    await this.endSessions(record.userId, {
      now,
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
      this.countFailure(verdict.attempt, user)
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
    await this.endSessions(userId, {
      now,
      keepFamilyId: await this.refreshTokens.liveFamilyOf(
        userId,
        currentRefreshToken,
      ),
      revokeAccessTokens: dto.revokeAccessTokens ?? false,
    })
    this.security?.emit(userId, { kind: 'password_changed' })
  }

  private endSessions(userId: string, end: PasswordChangeEnd): Promise<void> {
    return endSessionsAfterPasswordChange(
      { db: this.db.db, logger: this.logger },
      userId,
      end,
    )
  }
}
