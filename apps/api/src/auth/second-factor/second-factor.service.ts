import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import * as crypto from 'node:crypto'
import { and, desc, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm'
import { SecurityEvents } from '#/auth/security-events'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import { EmailService } from '#/email/email.service'
import { usersTable } from '#/database/schema'
import { DEMO_DOMAIN, onDemoDatabase, secondFactorsOf } from './factors'
import {
  RECOVERY_CODE_ALPHABET,
  RECOVERY_CODE_COUNT,
  RECOVERY_CODE_LENGTH,
  SECOND_FACTOR_BLOCK_MS,
  SECOND_FACTOR_CHALLENGE_TTL_SECONDS,
  SECOND_FACTOR_ERRORS,
  SECOND_FACTOR_MAX_FAILURES,
  EMAIL_CODE_RESEND_MS,
  EMAIL_CODE_TTL_MS,
} from './second-factor.constants'
import {
  emailSignInCodesTable,
  recoveryCodesTable,
  totpFactorsTable,
} from './second-factor.schema'
import { matchTotp, newTotpSecret, otpauthUri } from './totp'
import { recordSecuritySignal } from '#/monitoring'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/** What the password step answers when a second one is needed. */
export interface SecondFactorChallenge {
  token: string
  /** A passkey would do instead (Face ID). */
  passkey: boolean
  /** The account has an authenticator app. */
  totp: boolean
}

export interface SecondFactorStatus {
  passkeys: number
  totp: boolean
  recoveryCodesLeft: number
}

/** The audience of the second-step token: never an access token. */
const CHALLENGE_PURPOSE = 'second_factor'

const sha256 = (value: string) =>
  crypto.createHash('sha256').update(value).digest('hex')

/** `ABCDE-fghij`, `abcdefghij`, `abcde fghij` → `abcdefghij`. */
function normaliseRecoveryCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function newRecoveryCode(): string {
  const bytes = crypto.randomBytes(RECOVERY_CODE_LENGTH)
  let code = ''
  // 256 is not a multiple of the alphabet: redraw the bytes that would skew it.
  const limit = 256 - (256 % RECOVERY_CODE_ALPHABET.length)
  for (const byte of bytes) {
    if (byte >= limit) return newRecoveryCode()
    code += RECOVERY_CODE_ALPHABET[byte % RECOVERY_CODE_ALPHABET.length]
  }
  return `${code.slice(0, 5)}-${code.slice(5)}`
}

/**
 * Mandatory second factor (#566): a passkey or an authenticator app, plus
 * recovery codes. A password sign-in stops at a short-lived challenge until
 * a code is given (a passkey sign-in needs none: it is two factors already);
 * a session without any factor may only add one (`JwtGuard`).
 *
 * Wrong codes count per account, TOTP and recovery codes together: from the
 * fifth in a row, each try waits 15 minutes (429). Codes are single use: an
 * app's code moves `last_used_step` forward atomically, a recovery code is
 * spent by a conditional update, and the database refuses either again.
 */
@Injectable()
export class SecondFactorService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(EmailService) private readonly email: EmailService,
    @Optional()
    @Inject(SecurityEvents)
    private readonly security?: SecurityEvents,
  ) {}

  /** Signed with a key of its own: the access-token key never accepts it. */
  private challengeSecret(): string {
    return `${env.JWT_SECRET}:${CHALLENGE_PURPOSE}`
  }

  /**
   * After the right password: the token of the second step, and the
   * account's ways through it. The user picks one; the email code goes
   * only once they pick the email (`resendEmailCode`). `dataKey` is the
   * data key opened by the password (#745), wrapped by a secret the
   * caller puts in the `data_key` cookie: the token never opens it alone.
   */
  async challenge(
    userId: string,
    dataKey?: string,
  ): Promise<SecondFactorChallenge> {
    const { passkeys, totp } = await secondFactorsOf(this.db.db, userId)
    const token = this.jwt.sign(
      {
        sub: userId,
        purpose: CHALLENGE_PURPOSE,
        ...(dataKey ? { dk: dataKey } : {}),
      },
      {
        secret: this.challengeSecret(),
        expiresIn: SECOND_FACTOR_CHALLENGE_TTL_SECONDS,
      },
    )
    return { token, passkey: passkeys > 0, totp }
  }

  /** The email chosen on the second step, or « Renvoyer ». */
  async resendEmailCode(
    token: string,
  ): Promise<{ emailSent: boolean; demoCode?: string }> {
    const userId = this.readChallenge(token)
    const sent = await this.sendEmailCode(userId)
    return sent ? { emailSent: true, ...sent } : { emailSent: false }
  }

  /**
   * A new six-digit code by email; the pending ones stop working. While
   * one sent less than 30 seconds ago still waits, nothing new is sent
   * (`false`): that one works.
   */
  private async sendEmailCode(
    userId: string,
    now = new Date(),
  ): Promise<false | { demoCode?: string }> {
    const [user] = await this.db.db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!user) return false
    // A code still waiting, sent less than 30 seconds ago, is enough.
    const [pending] = await this.db.db
      .select({ createdAt: emailSignInCodesTable.createdAt })
      .from(emailSignInCodesTable)
      .where(
        and(
          eq(emailSignInCodesTable.userId, userId),
          isNull(emailSignInCodesTable.usedAt),
          gt(emailSignInCodesTable.expiresAt, now),
        ),
      )
      .orderBy(desc(emailSignInCodesTable.createdAt))
      .limit(1)
    if (
      pending &&
      now.getTime() - pending.createdAt.getTime() < EMAIL_CODE_RESEND_MS
    )
      return false
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
    await this.db.db.transaction(async (tx) => {
      await tx
        .update(emailSignInCodesTable)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailSignInCodesTable.userId, userId),
            isNull(emailSignInCodesTable.usedAt),
          ),
        )
      await tx.insert(emailSignInCodesTable).values({
        userId,
        codeHash: this.emailCodeHash(userId, code),
        createdAt: now,
        expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_MS),
      })
    })
    await this.email.sendSignInCode(user.email, code)
    // A demo account on a demo database without SMTP (the previews): its
    // password is public, so is its code; shown so the step can be tried.
    if (
      !env.smtpEnabled &&
      user.email.toLowerCase().endsWith(DEMO_DOMAIN) &&
      onDemoDatabase({
        databaseUrl: env.DATABASE_URL,
        nodeEnv: process.env['NODE_ENV'],
        stagingDatabase: env.DEMO_STAGING_DATABASE,
      })
    )
      return { demoCode: code }
    return {}
  }

  /** HMAC keyed by the server: six digits can't be found back from a copy. */
  private emailCodeHash(userId: string, code: string): string {
    return crypto
      .createHmac('sha256', `${env.JWT_SECRET}:email-code`)
      .update(`${userId}:${code}`)
      .digest('hex')
  }

  private async acceptEmailCode(
    userId: string,
    code: string,
    now: Date,
  ): Promise<'email' | null> {
    const spent = await this.db.db
      .update(emailSignInCodesTable)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailSignInCodesTable.userId, userId),
          eq(emailSignInCodesTable.codeHash, this.emailCodeHash(userId, code)),
          isNull(emailSignInCodesTable.usedAt),
          gt(emailSignInCodesTable.expiresAt, now),
        ),
      )
      .returning({ id: emailSignInCodesTable.id })
    return spent.length > 0 ? 'email' : null
  }

  private readChallenge(token: string): string {
    return this.readChallengePayload(token).userId
  }

  /** The wrapped data key a valid challenge carries (#745), if any. */
  challengeDataKey(token: string): string | undefined {
    return this.readChallengePayload(token).dataKey
  }

  private readChallengePayload(token: string): {
    userId: string
    dataKey?: string
  } {
    try {
      const payload = this.jwt.verify<{
        sub?: unknown
        purpose?: unknown
        dk?: unknown
      }>(token, { secret: this.challengeSecret() })
      if (
        payload.purpose !== CHALLENGE_PURPOSE ||
        typeof payload.sub !== 'string'
      )
        throw new Error('purpose')
      return {
        userId: payload.sub,
        dataKey: typeof payload.dk === 'string' ? payload.dk : undefined,
      }
    } catch {
      throw new UnauthorizedException(SECOND_FACTOR_ERRORS.INVALID_CHALLENGE)
    }
  }

  /**
   * The second step of a password sign-in: the user whose challenge it is,
   * once a code of theirs (app or recovery) is accepted.
   */
  async verifyChallenge(
    token: string,
    code: string,
    now = new Date(),
  ): Promise<string> {
    const userId = this.readChallenge(token)
    // Counted before it is judged (#826): parallel wrong codes can't all
    // pass a read of the block before any of them is counted.
    await this.countAttempt(userId, now)

    const trimmed = code.trim().replace(/\s+/g, '')
    const accepted = /^\d{6}$/.test(trimmed)
      ? ((await this.acceptTotp(userId, trimmed, now)) ??
        (await this.acceptEmailCode(userId, trimmed, now)))
      : await this.acceptRecoveryCode(userId, code, now)
    if (!accepted) {
      recordSecuritySignal('second_step_failed')
      this.security?.signInFailed(userId, 'second_step')
      throw new UnauthorizedException(SECOND_FACTOR_ERRORS.INVALID_CODE)
    }
    await this.db.db
      .update(usersTable)
      .set({ secondFactorFailures: 0, secondFactorBlockedUntil: null })
      .where(eq(usersTable.id, userId))
    if (accepted === 'recovery')
      this.security?.emit(userId, { kind: 'recovery_code_used' })
    return userId
  }

  /**
   * Counts one attempt, or refuses it while the account waits, in one
   * statement: the row lock makes parallel attempts take their turn, so at
   * most `SECOND_FACTOR_MAX_FAILURES` wrong codes in a row are ever judged
   * (#826). The attempt that reaches the limit starts the wait itself; a
   * right code then clears both.
   */
  private async countAttempt(userId: string, now: Date): Promise<void> {
    const at = now.toISOString()
    const blockedUntil = new Date(
      now.getTime() + SECOND_FACTOR_BLOCK_MS,
    ).toISOString()
    const [counted] = await this.db.db
      .update(usersTable)
      .set({
        secondFactorFailures: sql`${usersTable.secondFactorFailures} + 1`,
        secondFactorBlockedUntil: sql`case when ${usersTable.secondFactorFailures} + 1 >= ${SECOND_FACTOR_MAX_FAILURES} then ${blockedUntil}::timestamptz else null end`,
      })
      .where(
        and(
          eq(usersTable.id, userId),
          sql`(${usersTable.secondFactorBlockedUntil} is null or ${usersTable.secondFactorBlockedUntil} <= ${at}::timestamptz)`,
        ),
      )
      .returning({ id: usersTable.id })
    if (counted) return

    const [user] = await this.db.db
      .select({ until: usersTable.secondFactorBlockedUntil })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!user)
      throw new UnauthorizedException(SECOND_FACTOR_ERRORS.INVALID_CHALLENGE)
    throw tooMany(user.until ?? now, now)
  }

  /** The confirmed app's code, spent at once; a replay finds the step used. */
  private async acceptTotp(
    userId: string,
    code: string,
    now: Date,
  ): Promise<'totp' | null> {
    const [factor] = await this.db.db
      .select()
      .from(totpFactorsTable)
      .where(
        and(
          eq(totpFactorsTable.userId, userId),
          isNotNull(totpFactorsTable.confirmedAt),
        ),
      )
    if (!factor) return null
    const step = matchTotp(factor.secret, code, now, factor.lastUsedStep)
    if (step === null) return null
    const spent = await this.db.db
      .update(totpFactorsTable)
      .set({ lastUsedStep: step })
      .where(
        and(
          eq(totpFactorsTable.id, factor.id),
          sql`(${totpFactorsTable.lastUsedStep} is null or ${totpFactorsTable.lastUsedStep} < ${step})`,
        ),
      )
      .returning({ id: totpFactorsTable.id })
    return spent.length > 0 ? 'totp' : null
  }

  private async acceptRecoveryCode(
    userId: string,
    code: string,
    now: Date,
  ): Promise<'recovery' | null> {
    const normalised = normaliseRecoveryCode(code)
    if (normalised.length !== RECOVERY_CODE_LENGTH) return null
    const spent = await this.db.db
      .update(recoveryCodesTable)
      .set({ usedAt: now })
      .where(
        and(
          eq(recoveryCodesTable.userId, userId),
          eq(recoveryCodesTable.codeHash, sha256(normalised)),
          isNull(recoveryCodesTable.usedAt),
        ),
      )
      .returning({ id: recoveryCodesTable.id })
    return spent.length > 0 ? 'recovery' : null
  }

  async status(userId: string): Promise<SecondFactorStatus> {
    const { passkeys, totp } = await secondFactorsOf(this.db.db, userId)
    const [{ left }] = await this.db.db
      .select({ left: sql<number>`count(*)::int` })
      .from(recoveryCodesTable)
      .where(
        and(
          eq(recoveryCodesTable.userId, userId),
          isNull(recoveryCodesTable.usedAt),
        ),
      )
    return { passkeys, totp, recoveryCodesLeft: Number(left) }
  }

  /**
   * A new pending app secret (any earlier pending one is dropped). The
   * confirmed app, if any, keeps working until the new one is confirmed.
   */
  async setupTotp(userId: string): Promise<{ secret: string; uri: string }> {
    const [user] = await this.db.db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!user) throw new UnauthorizedException()
    const secret = newTotpSecret()
    await this.db.db.transaction(async (tx) => {
      await tx
        .delete(totpFactorsTable)
        .where(
          and(
            eq(totpFactorsTable.userId, userId),
            isNull(totpFactorsTable.confirmedAt),
          ),
        )
      await tx.insert(totpFactorsTable).values({ userId, secret })
    })
    return { secret, uri: otpauthUri(secret, user.email) }
  }

  /**
   * Confirms the pending app with its first code: it becomes the account's
   * app (the previous one, if any, is removed in the same transaction).
   * The first factor of an account comes with its recovery codes.
   */
  async confirmTotp(
    userId: string,
    code: string,
    now = new Date(),
  ): Promise<{ recoveryCodes: string[] | null }> {
    const result = await this.db.db.transaction(async (tx) => {
      const [pending] = await tx
        .select()
        .from(totpFactorsTable)
        .where(
          and(
            eq(totpFactorsTable.userId, userId),
            isNull(totpFactorsTable.confirmedAt),
          ),
        )
      if (!pending)
        throw new BadRequestException(SECOND_FACTOR_ERRORS.NO_PENDING_TOTP)
      const step = matchTotp(pending.secret, code.trim(), now, null)
      if (step === null)
        throw new BadRequestException(SECOND_FACTOR_ERRORS.INVALID_CODE)
      await tx
        .delete(totpFactorsTable)
        .where(
          and(
            eq(totpFactorsTable.userId, userId),
            isNotNull(totpFactorsTable.confirmedAt),
          ),
        )
      await tx
        .update(totpFactorsTable)
        .set({ confirmedAt: now, lastUsedStep: step })
        .where(eq(totpFactorsTable.id, pending.id))
      return { recoveryCodes: await this.firstRecoveryCodes(tx, userId) }
    })
    this.security?.emit(userId, { kind: 'totp_added' })
    return result
  }

  /** Removes the app; refused when it is the account's last factor. */
  async removeTotp(userId: string): Promise<void> {
    const { totp } = await secondFactorsOf(this.db.db, userId)
    if (!totp) throw new NotFoundException(SECOND_FACTOR_ERRORS.NO_TOTP)
    await this.db.db
      .delete(totpFactorsTable)
      .where(eq(totpFactorsTable.userId, userId))
    this.security?.emit(userId, { kind: 'totp_removed' })
  }

  /**
   * After a factor is added: the account's first recovery codes when it has
   * none left unused, else `null` (they are never shown twice).
   */
  async firstRecoveryCodes(
    executor: Executor,
    userId: string,
  ): Promise<string[] | null> {
    const [unused] = await executor
      .select({ id: recoveryCodesTable.id })
      .from(recoveryCodesTable)
      .where(
        and(
          eq(recoveryCodesTable.userId, userId),
          isNull(recoveryCodesTable.usedAt),
        ),
      )
      .limit(1)
    if (unused) return null
    return this.writeRecoveryCodes(executor, userId)
  }

  /** A new batch of ten; the old ones (used or not) stop working. */
  async regenerateRecoveryCodes(userId: string): Promise<string[]> {
    const codes = await this.db.db.transaction((tx) =>
      this.writeRecoveryCodes(tx, userId),
    )
    this.security?.emit(userId, { kind: 'recovery_codes_renewed' })
    return codes
  }

  private async writeRecoveryCodes(
    executor: Executor,
    userId: string,
  ): Promise<string[]> {
    const codes = new Set<string>()
    while (codes.size < RECOVERY_CODE_COUNT) codes.add(newRecoveryCode())
    await executor
      .delete(recoveryCodesTable)
      .where(eq(recoveryCodesTable.userId, userId))
    await executor.insert(recoveryCodesTable).values(
      [...codes].map((code) => ({
        userId,
        codeHash: sha256(normaliseRecoveryCode(code)),
      })),
    )
    return [...codes]
  }
}

function tooMany(until: Date, now: Date): HttpException {
  const seconds = Math.max(
    1,
    Math.ceil((until.getTime() - now.getTime()) / 1000),
  )
  return new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: SECOND_FACTOR_ERRORS.TOO_MANY_FAILURES,
      retryAfter: seconds,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  )
}
