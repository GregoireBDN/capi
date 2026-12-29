/**
 * Rate limiting configuration shared by the global ThrottlerModule
 * (app.module.ts) and the per-route @Throttle() overrides (auth.controller.ts).
 */

/** Sliding window applied to every throttler, in milliseconds (1 minute). */
export const THROTTLE_TTL = 60_000

/**
 * Max requests per THROTTLE_TTL window, per address (an IPv6 address counts
 * by its /64, `common/http/address-bucket.ts`, #824) and per route.
 */
export const THROTTLE_LIMITS = {
  /** Default applied to all routes unless overridden. */
  global: 60,
  /** Sensitive auth routes (bruteforce / credential stuffing / email spam). */
  login: 5,
  register: 5,
  /** Invitation sign-up (#546): like `register`, the code can't be guessed. */
  invitation: 5,
  forgotPassword: 3,
  /** « Ne plus recevoir » from an email (#580): signed, no session. */
  unsubscribe: 10,
  resendVerification: 3,
  /**
   * Proof-of-work challenges (#567): one per form shown, and a new one after
   * each send; free to give, the work is on the asking side.
   */
  proofOfWork: 30,
  /**
   * Passkeys: a sign-in or registration verification counts like a login
   * attempt; options are asked on every visit of the sign-in page (conditional
   * UI) and again on a button press, hence a little more room.
   */
  passkeyOptions: 10,
  passkeyVerify: 5,
  /** The second step after the password (#566): a code, like a login. */
  secondFactorVerify: 5,
  /** « Recevoir un code par email » (#566). */
  secondFactorEmail: 3,
  /** Token renewal — generous enough for legitimate access-token expiry. */
  refresh: 30,
  /**
   * Remote MCP OAuth (#78): public routes called by the connector's servers.
   * Registration happens once per connection; the token endpoint serves code
   * exchanges and refreshes (every 15 minutes per connection).
   */
  oauthRegister: 5,
  oauthToken: 20,
  /** « Télécharger mes données » (#548): each archive reads every table. */
  dataExport: 5,
  /** « Envoyer un email de test » (#677, the admin page #560). */
  testEmail: 3,
  /** « Envoyer un essai » (#721): one push to the calling device. */
  testPush: 5,
} as const

/**
 * Per-account limits of the heavy routes (#824), per THROTTLE_TTL window and
 * per route, set on the session bucket and the token bucket alike with
 * `@ThrottlePerAccount()`: the per-address limit alone lets one account
 * spread its requests over many addresses.
 */
export const ACCOUNT_LIMITS = {
  /** Reads a file the user sends: import previews and commits, PDFs, vault. */
  fileReading: 10,
  /** Asks the price API or the chains: valuation, wallet sync. */
  valuation: 20,
  /** « Télécharger mes données »: like `THROTTLE_LIMITS.dataExport`. */
  dataExport: 5,
  /**
   * Asks IGN's Géoplateforme (#1125): address suggestions as one types
   * (paced by the screen) and a road distance. IGN serves 5 a second per
   * server address, for every user together.
   */
  routing: 40,
  /** The testers' counters (#1523): one a minute per device, and on leaving. */
  usage: 20,
  /** « Un retour » (#1685): a picture and a few words, by hand. */
  feedback: 5,
  /** Asks a bank connection provider (#1312): banks, consents. */
  bankConsent: 10,
} as const

/**
 * Extra bucket for requests carrying `Authorization: Bearer`, keyed by the
 * token's hash rather than the IP (the IP bucket above still applies). Lets a
 * script or the MCP server be throttled on its own, whoever relays it.
 */
export const ACCESS_TOKEN_THROTTLER = {
  name: 'access-token',
  ttl: THROTTLE_TTL,
  limit: 60,
} as const

/**
 * Extra bucket for browser sessions, keyed by the signed-in user's id (#824;
 * `auth/session-user.throttler.ts`): the IP bucket above still applies, and
 * requests with a bearer token go to the token bucket instead.
 */
export const SESSION_USER_THROTTLER = {
  name: 'user',
  ttl: THROTTLE_TTL,
  /**
   * Five times the per-address default: one account rightly uses several
   * devices at once, and the phone layout audit runs six browsers on one
   * session. Still holds back a burst spread over many addresses.
   */
  limit: 300,
} as const
