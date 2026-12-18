import * as crypto from 'node:crypto'
import { and, eq, isNull, lt, or, sql, type SQL } from 'drizzle-orm'
import { passwordSignInAttemptsTable } from '#/auth/auth.schema'
import type { DatabaseService } from '#/database/database.service'
import { DAY_MS, MINUTE_MS, SECOND_MS } from '#/common/durations'

/**
 * Per-account password sign-in lockout (#565). The per-IP throttle (5 a
 * minute) does nothing against guesses spread over many addresses; this
 * counts the attempts per email address instead, whichever IP sends them.
 *
 * - Attempts 1 to 4 run freely.
 * - From the 5th, the next attempt waits: 15 s, then 30 s, 1 min, 2 min, 4 min.
 * - From the 10th, the account is locked 15 minutes after each attempt, and
 *   its owner gets an email (once, at the 10th) with a reset link.
 * - A success, or a new password from a reset link, clears the counter; 24
 *   hours without an attempt start it again from 1.
 *
 * The attempt is counted before the password is checked, in one locked
 * statement, so parallel guesses can't all slip through the free attempts.
 * An unknown address is counted and locked like a known one, so a refusal
 * never tells whether the address has an account. Passkeys never read this:
 * they can't be guessed.
 */

/** Attempts that never wait. */
const FREE_ATTEMPTS = 4
/** From this attempt on, the account is locked after each one. */
export const LOCK_AT_ATTEMPT = 10
/** The lock's length. */
const LOCK_MS = 15 * MINUTE_MS
/** First wait, doubled at each attempt until the lock. */
const FIRST_WAIT_MS = 15_000
/** The counter starts again after this long without an attempt. */
const ATTEMPTS_WINDOW_MS = DAY_MS

/** How long to wait after attempt `n` (1-based) before the next one. */
export function waitAfterAttempt(n: number): number {
  if (n <= FREE_ATTEMPTS) return 0
  if (n >= LOCK_AT_ATTEMPT) return LOCK_MS
  return FIRST_WAIT_MS * 2 ** (n - FREE_ATTEMPTS - 1)
}

/** `waitAfterAttempt` in SQL: when attempt `n` lets the next one in. */
function waitUntil(n: SQL, now: Date): SQL {
  const at = sql`${now.toISOString()}::timestamptz`
  return sql`CASE WHEN ${n} <= ${FREE_ATTEMPTS} THEN NULL WHEN ${n} >= ${LOCK_AT_ATTEMPT} THEN ${at} + make_interval(secs => ${LOCK_MS / SECOND_MS}) ELSE ${at} + make_interval(secs => ${FIRST_WAIT_MS / SECOND_MS} * power(2, ${n} - ${FREE_ATTEMPTS + 1})) END`
}

/**
 * The address as stored: a keyed SHA-256 (HMAC with the server's secret), so
 * the table holds no address and a stolen copy can't be checked against a
 * list of addresses without the secret.
 */
export function emailKey(email: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(email.trim().toLowerCase())
    .digest('hex')
}

export type AttemptVerdict =
  /** Go on and check the password; `attempt` is this one's number. */
  | { allowed: true; attempt: number }
  /** Refused before any check; try again in `retryAfterSeconds`. */
  | { allowed: false; retryAfterSeconds: number }

export class SignInLockout {
  constructor(
    private readonly database: DatabaseService,
    private readonly secret: () => string,
  ) {}

  /**
   * Counts one password attempt for `email`, or refuses it while the address
   * waits. Expired rows are swept on the way (a row never outlives its 24
   * hours by much).
   */
  async attempt(email: string, now = new Date()): Promise<AttemptVerdict> {
    const key = emailKey(email, this.secret())
    const windowStart = new Date(now.getTime() - ATTEMPTS_WINDOW_MS)
    return this.database.db.transaction(async (tx) => {
      await tx
        .delete(passwordSignInAttemptsTable)
        .where(
          and(
            lt(passwordSignInAttemptsTable.lastAttemptAt, windowStart),
            or(
              isNull(passwordSignInAttemptsTable.blockedUntil),
              lt(passwordSignInAttemptsTable.blockedUntil, now),
            ),
          ),
        )

      // Counted only when not waiting, and the wait it earns written in the
      // same statement: a parallel attempt finds it, whatever the isolation
      // (#826).
      const attempts = sql`CASE WHEN ${passwordSignInAttemptsTable.lastAttemptAt} < ${windowStart.toISOString()}::timestamptz THEN 1 ELSE ${passwordSignInAttemptsTable.attempts} + 1 END`
      const [counted] = await tx
        .insert(passwordSignInAttemptsTable)
        .values({ emailKey: key, attempts: 1, lastAttemptAt: now })
        .onConflictDoUpdate({
          target: passwordSignInAttemptsTable.emailKey,
          set: {
            attempts,
            lastAttemptAt: now,
            blockedUntil: waitUntil(attempts, now),
          },
          setWhere: sql`${passwordSignInAttemptsTable.blockedUntil} IS NULL OR ${passwordSignInAttemptsTable.blockedUntil} <= ${now.toISOString()}::timestamptz`,
        })
        .returning({ attempts: passwordSignInAttemptsTable.attempts })

      if (!counted) {
        const [row] = await tx
          .select({ blockedUntil: passwordSignInAttemptsTable.blockedUntil })
          .from(passwordSignInAttemptsTable)
          .where(eq(passwordSignInAttemptsTable.emailKey, key))
        const until = row?.blockedUntil?.getTime() ?? now.getTime()
        return {
          allowed: false,
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((until - now.getTime()) / SECOND_MS),
          ),
        }
      }

      return { allowed: true, attempt: counted.attempts }
    })
  }

  /** A success or a new password: the address starts again from nothing. */
  async clear(email: string): Promise<void> {
    await this.database.db
      .delete(passwordSignInAttemptsTable)
      .where(
        eq(
          passwordSignInAttemptsTable.emailKey,
          emailKey(email, this.secret()),
        ),
      )
  }
}

/**
 * Failed password sign-ins across the whole instance, per minute (#565): a
 * spray over many addresses stays under every per-address limit, so past
 * {@link INSTANCE_FAILURES_ALERT_PER_MINUTE} a warning is logged, once a
 * minute, with the count only (the monitoring of #554 alerts on it).
 */
export const INSTANCE_FAILURES_ALERT_PER_MINUTE = 30

export class InstanceFailureCounter {
  private minute = -1
  private count = 0
  private warned = false

  constructor(private readonly warn: (message: string) => void) {}

  record(now = Date.now()): void {
    const minute = Math.floor(now / MINUTE_MS)
    if (minute !== this.minute) {
      this.minute = minute
      this.count = 0
      this.warned = false
    }
    this.count++
    if (!this.warned && this.count > INSTANCE_FAILURES_ALERT_PER_MINUTE) {
      this.warned = true
      this.warn(
        `Failed password sign-ins above ${INSTANCE_FAILURES_ALERT_PER_MINUTE} this minute`,
      )
    }
  }
}
