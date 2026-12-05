/** Recovery codes per batch (#566). */
export const RECOVERY_CODE_COUNT = 10
/** A recovery code: 10 characters of a 32-letter alphabet (50 bits), shown `xxxxx-xxxxx`. */
export const RECOVERY_CODE_LENGTH = 10
/** Lowercase letters and digits without 0, 1, i, l, o: nothing to misread. */
export const RECOVERY_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
/** The step after the password lasts this long (#566). */
export const SECOND_FACTOR_CHALLENGE_TTL_SECONDS = 5 * 60
/** Wrong codes in a row before the account waits. */
export const SECOND_FACTOR_MAX_FAILURES = 5
/** How long it waits from then on, after each wrong code. */
export const SECOND_FACTOR_BLOCK_MS = 15 * 60 * 1000
/** An email code works this long. */
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000
/** A new email code at most this often. */
export const EMAIL_CODE_RESEND_MS = 30 * 1000

export const SECOND_FACTOR_ERRORS = {
  INVALID_CODE: 'Invalid code',
  INVALID_CHALLENGE: 'Sign in again',
  TOO_MANY_FAILURES: 'Too many wrong codes',
  NO_PENDING_TOTP: 'No authenticator app being set up',
  NO_TOTP: 'No authenticator app',
} as const
