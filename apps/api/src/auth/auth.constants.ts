import { SECOND_MS } from '#/common/durations'
export const BCRYPT_SALT_ROUNDS = 10
/** New passwords (sign-up, reset, change): ASVS 2.1.1. Older ones keep working. */
export const PASSWORD_MIN_LENGTH = 12
/** bcrypt reads only the first 72 bytes: longer passwords are refused. */
export const PASSWORD_MAX_BYTES = 72
/** Short-lived access token (JWT) — 15 minutes. */
export const ACCESS_TOKEN_TTL_SECONDS = 60 * 15
/** How long « Voir un exemple » stays open without being asked again (#1538). */
export const EXAMPLE_PASS_TTL_SECONDS = 60 * 60 * 2
/** Long-lived rotating refresh token — 30 days. */
export const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30
export const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_SECONDS * SECOND_MS
/**
 * Absolute session lifetime (ASVS 3.3.2): a refresh-token family can be
 * renewed for at most 90 days after its password or passkey sign-in, however
 * often it is used. Then the owner signs in again.
 */
export const SESSION_MAX_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000
/**
 * A refresh token rotated less than this long ago and presented again, while
 * none of its successors has been used, gets a new successor instead of
 * burning the family (#292): the response carrying the rotated cookies was
 * lost (network drop, iOS suspending the app mid-request, the web server
 * restarting) and the browser still holds the previous token. The unused
 * successor is dropped as soon as one of them is renewed, and presenting a
 * token after the grace, or once a successor was used, is still reuse.
 */
export const SESSION_REFRESH_REUSE_GRACE_MS = 60_000
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000
/** An invitation link works for 7 days (#546); resending makes a new one. */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000
/**
 * How long after an account was made the same sign-up may be sent again and
 * get in (#1916): its first answer was lost on the way.
 */
export const SIGN_UP_AGAIN_MS = 15 * 60 * 1000
/**
 * An invitation never accepted goes by itself this many days after its code
 * expired (#759): the invited user, and the invitation with it.
 */
export const INVITATION_REMOVED_AFTER_DAYS = 30
/**
 * A session counts as fresh for this long after a password or passkey sign-in
 * (`auth_time` claim). Adding or revoking a passkey, creating an access token
 * and deleting the account need a fresh session (`FreshAuthGuard`).
 */
export const FRESH_AUTH_MAX_AGE_SECONDS = 5 * 60

export const AUTH_ERRORS = {
  REGISTRATION_CLOSED: 'Registration is closed',
  INVALID_CREDENTIALS: 'Invalid credentials',
  INVALID_VERIFICATION_LINK: 'Invalid or expired link',
  /**
   * The link of an account made from a link to share (#1747): it verifies
   * the address only from that account's own session.
   */
  SIGN_IN_TO_VERIFY: 'Sign in to verify this address',
  USER_NOT_FOUND: 'User not found',
  /** Anything but a read while looking at the example account (#1538). */
  EXAMPLE_READ_ONLY: 'The example is read only',
  EMAIL_ALREADY_VERIFIED: 'Email already verified',
  INVALID_RESET_TOKEN: 'Invalid or expired token',
  INVALID_REFRESH_TOKEN: 'Invalid or expired session',
  REAUTHENTICATION_REQUIRED: 'Recent authentication required',
  WRONG_CURRENT_PASSWORD: 'Current password is incorrect',
  SAME_PASSWORD: 'New password must differ from the current one',
  /** Wrong, used, expired or revoked: one answer for all (#546). */
  INVALID_INVITATION: 'Invalid or expired invitation',
  /** An invitation sign-up needs a password, a passkey or both. */
  NO_SIGN_IN_FACTOR: 'A password or a passkey is required',
  EMAIL_TAKEN: 'An account already uses this email',
  /** A shared link's guest gives their address (#1693). */
  EMAIL_REQUIRED: 'An email is required',
  INVITATION_NOT_FOUND: 'Invitation not found',
  /** Suspended by the admin (#560): told only after the right password. */
  ACCOUNT_SUSPENDED: 'Account suspended',
  /** Missing, wrong, expired or spent proof of work (#567). */
  PROOF_OF_WORK_REQUIRED: 'Proof of work required',
  /** Every data route waits for the address to be verified (#567). */
  EMAIL_NOT_VERIFIED: 'Email not verified',
  /** Too many password attempts for this address (#565). */
  TOO_MANY_ATTEMPTS: 'Too many attempts',
  /**
   * The admin account signs in on its own tailnet site only (ADR 0010, #568,
   * #1764; `admin-door.ts`). Told only after the right credentials; the
   * sign-in screens of the web and phone apps know this sentence.
   */
  ADMIN_TAILNET_ONLY: 'Admin account signs in on the tailnet only',
} as const
