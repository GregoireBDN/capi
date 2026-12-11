import { randomBytes } from 'node:crypto'
import { keyringFromEnv } from '#/common/encryption/field-encryption'
import { z } from 'zod'
import { evmRpcUrls } from '#/crypto/wallet-sync/chains'
import { resolveRemoteMcp } from '#/auth/oauth/remote-mcp.config'
import {
  compileTrustedProxies,
  DEFAULT_TRUSTED_PROXIES,
  parseTrustedProxies,
} from './trusted-proxies'

/**
 * Validated environment configuration, parsed once at module load.
 *
 * A single Zod schema describes every variable the API reads. It is validated
 * against `process.env` at boot: any missing or invalid variable crashes the
 * process with an explicit message instead of failing obscurely later. Import
 * `env` from here instead of touching `process.env` directly.
 */

const isProduction = process.env['NODE_ENV'] === 'production'

/** Minimum `JWT_SECRET` length in production (`openssl rand -hex 32` gives 64). */
export const JWT_SECRET_MIN_LENGTH = 32

/** Dev/test fallback matching the docker-compose Postgres service. */
const DEV_DATABASE_URL = 'postgres://user:password@localhost:5432/finances'

/**
 * Required in production (a missing value crashes the boot); outside production
 * it falls back to a sane local default so the app runs without a fully
 * populated `.env`.
 */
const requiredInProduction = (name: string, devDefault: string) =>
  isProduction
    ? z
        .string({ error: `${name} is required when NODE_ENV=production` })
        .min(1, `${name} is required when NODE_ENV=production`)
    : z.string().min(1).default(devDefault)

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  /** Listen address: localhost by default; 0.0.0.0 in the Docker image. */
  HOST: z.string().min(1).default('localhost'),
  APP_URL: z.url().default('http://localhost:3000'),

  /**
   * Passkeys (WebAuthn): relying party id (a domain, no scheme or port) and the
   * exact origin the browser signs in from. Both default to `APP_URL`'s host
   * name and origin; override them only if the app is reached elsewhere.
   */
  WEBAUTHN_RP_ID: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  WEBAUTHN_ORIGIN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url().optional(),
  ),
  /**
   * The admin account's own host (ADR 0010, #568), e.g.
   * `https://admin.capi.<domain>`: tailnet only, same containers. Its origin
   * is accepted beside `APP_URL`'s (passkeys, the same-origin check, CORS);
   * its host must sit under the passkeys' relying party id. Empty = none.
   */
  ADMIN_APP_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url().optional(),
  ),
  /**
   * `true` once every Caddy site sets `X-Capi-Edge` (#568): a request
   * without it then counts as coming from the public edge (fail closed).
   * Otherwise a missing header counts as the tailnet (`common/http/edge.ts`).
   */
  EDGE_HEADER_REQUIRED: z
    .string()
    .optional()
    .transform((value) => value === 'true'),

  /**
   * Peers allowed to set the client IP through `X-Forwarded-For` (Fastify
   * `trustProxy`): the web server's `/api` proxy. See `trusted-proxies.ts`.
   */
  TRUSTED_PROXIES: z
    .string()
    .default(DEFAULT_TRUSTED_PROXIES)
    .transform(parseTrustedProxies)
    .superRefine((entries, ctx) => {
      try {
        compileTrustedProxies(entries)
      } catch (error) {
        ctx.addIssue({
          code: 'custom',
          message: `invalid entry (${(error as Error).message}); expected IPs, CIDR ranges, loopback, linklocal, uniquelocal or none`,
        })
      }
    }),

  DATABASE_URL: requiredInProduction('DATABASE_URL', DEV_DATABASE_URL),

  /**
   * The owner role, for migrations and seeds (#557): the API itself connects
   * as `capi_app` (`DATABASE_URL`), under row-level security. Empty = the
   * same as `DATABASE_URL` (dev, specs).
   */
  MIGRATION_DATABASE_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  /**
   * Password `migrate.ts` gives the `capi_app` role (#557), which then may
   * sign in. Empty = the role exists without a password (dev, specs).
   */
  APP_DB_PASSWORD: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(16).optional(),
  ),

  /**
   * Secret used to sign auth JWTs (HS256). Required in production, and at
   * least {@link JWT_SECRET_MIN_LENGTH} characters long (#182): a missing or
   * short secret makes every session forgeable. Outside production we
   * generate an ephemeral per-boot secret (below) so local dev works without a
   * configured secret while never exposing a fixed default.
   */
  JWT_SECRET: isProduction
    ? z
        .string({ error: 'JWT_SECRET is required when NODE_ENV=production' })
        .min(1, 'JWT_SECRET is required when NODE_ENV=production')
        .refine(
          (value) =>
            value.length === 0 || value.length >= JWT_SECRET_MIN_LENGTH,
          `JWT_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} characters when NODE_ENV=production (generate one with \`openssl rand -hex 32\`)`,
        )
    : z.string().min(1).optional(),

  // SMTP — dev defaults target the Mailpit container. In production SMTP is
  // required (#567: no account is usable before its email is verified), unless
  // SMTP_OPTIONAL=true says this server sends none on purpose: staging and the
  // previews, whose demo accounts are verified already. Then no email is sent
  // and `/api/health` leaves SMTP out.
  SMTP_HOST: isProduction
    ? z.preprocess(
        (value) => (value === '' ? undefined : value),
        z.string().min(1).optional(),
      )
    : z.string().min(1).default('localhost'),
  SMTP_OPTIONAL: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  // Env values are strings; only the literal "true" enables TLS.
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  /**
   * Security alerts to the owner's phone (#570): an ntfy topic URL
   * (`https://ntfy.sh/<secret topic>` or a self-hosted server) and its
   * optional access token. Unset, alerts are log lines only
   * (docs/runbooks/incident.md).
   */
  SECURITY_ALERT_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url({ protocol: /^https?$/ }).optional(),
  ),
  SECURITY_ALERT_TOKEN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  // The sender's address: emails go out as `Capi <EMAIL_FROM>` (#677), with
  // their Message-ID on its domain. A value with its own name (`Name <a@b>`)
  // is kept as is. EMAIL_REPLY_TO (optional) receives the answers.
  EMAIL_FROM: z.string().default('noreply@capi.app'),
  EMAIL_REPLY_TO: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),

  // Web Push (#721): the server's VAPID key pair (base64url, as
  // `npx web-push generate-vapid-keys` prints them). Both or neither: without
  // them, the API makes a pair once and keeps it in the database
  // (`web_push_keys`). VAPID_SUBJECT: who the push services may contact,
  // `mailto:` or `https:` (default: APP_URL when https, else EMAIL_FROM).
  VAPID_PUBLIC_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{80,100}$/, 'base64url P-256 public key')
      .optional(),
  ),
  VAPID_PRIVATE_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{40,50}$/, 'base64url P-256 private key')
      .optional(),
  ),
  VAPID_SUBJECT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^(mailto:|https:\/\/)/, 'mailto: or https:// URL')
      .optional(),
  ),

  // Crypto prices (CoinGecko public API, key-less). Only asset ids are sent.
  // Anything but the literal "false" keeps it enabled.
  PRICE_API_ENABLED: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),
  PRICE_API_URL: z.url().default('https://api.coingecko.com/api/v3'),
  /** How long a fetched price is fresh before it is asked again. */
  PRICE_CACHE_TTL_SECONDS: z.coerce.number().int().min(30).default(600),
  /**
   * The daily close of crypto accounts (#366): one computed value per day,
   * shortly after midnight (Europe/Paris), and a catch-up on boot. Anything
   * but the literal "false" keeps it on.
   */
  CRYPTO_DAILY_CLOSE_ENABLED: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),

  // Wallet sync (#129, ADR 0002): reads wallet balances from their public
  // keys on key-less public endpoints, which then see the addresses. Opt-in:
  // anything but the literal "true" keeps it off and sends nothing.
  WALLET_SYNC_ENABLED: z
    .string()
    .optional()
    .transform((value) => value === 'true'),

  /**
   * Demo sign-in of the pull request previews (#608, `auth/demo-sign-in.ts`):
   * the sign-in page signs in the demo account by itself. Anything but the
   * literal "true" keeps it off, and it also needs `DEMO_STAGING_DATABASE`
   * to name the `_staging` database the API runs on.
   */
  DEMO_AUTO_SIGN_IN: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  /**
   * A second factor is required on every account (#566). Only the literal
   * "false" turns it off, and only outside production (local runs, specs).
   */
  SECOND_FACTOR_REQUIRED: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),
  /**
   * Sign in with Google (#896, ADR 0012): the OAuth client made in Google
   * Cloud console, redirect `<APP_URL>/api/auth/oidc/google/callback`. Both
   * set turn it on; otherwise there is no Google button (staging, previews,
   * local runs).
   */
  GOOGLE_CLIENT_ID: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  GOOGLE_CLIENT_SECRET: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  /**
   * Picking a file in Google Drive (#898): Google Picker's API key (restrict
   * it to the Picker API and the app's address) and the Cloud project's
   * number (the Picker's app id, so `drive.file` reaches what is picked).
   * With the Google client above, both turn on « Drive »; otherwise the
   * import screens show the phone's own picker only.
   */
  GOOGLE_PICKER_API_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  GOOGLE_PROJECT_NUMBER: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^\d{1,20}$/)
      .optional(),
  ),
  /**
   * Sign in with Apple (#897): the Services ID (its return URL
   * `<APP_URL>/api/auth/oidc/apple/callback`), the team id, and the « Sign in
   * with Apple » key's id and private key (the `.p8` file: its PEM with `\n`
   * for line breaks, or the whole file in base64). All four set turn it on;
   * Capi signs its own short client secret with the key, never stored.
   */
  APPLE_CLIENT_ID: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  APPLE_TEAM_ID: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^[A-Z0-9]{10}$/)
      .optional(),
  ),
  APPLE_KEY_ID: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^[A-Z0-9]{10}$/)
      .optional(),
  ),
  APPLE_PRIVATE_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  /**
   * Sign in with Microsoft (#897), off unless asked: the app registration's
   * client id and secret (return URL `<APP_URL>/api/auth/oidc/microsoft/callback`)
   * and its tenant, `consumers` (personal accounts, the default) or a
   * directory's id.
   */
  MICROSOFT_CLIENT_ID: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  MICROSOFT_CLIENT_SECRET: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  MICROSOFT_TENANT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(
        /^(consumers|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/,
      )
      .optional(),
  ),
  /** The staging or preview database the demo seed may write (#421). */
  DEMO_STAGING_DATABASE: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  /** Esplora REST API (mempool.space, or a self-hosted instance). */
  ESPLORA_URL: z.url().default('https://mempool.space/api'),
  /**
   * Minimum spacing between two Esplora requests (#268): one per second by
   * default, which mempool.space's public API keeps answering; lower it for a
   * self-hosted instance.
   */
  ESPLORA_MIN_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(0)
    .max(60_000)
    .default(1000),
  /**
   * JSON object of EVM JSON-RPC URLs keyed by chain id, overriding the
   * public defaults (`{"1":"https://my-node/rpc"}`; `""` turns a chain off).
   */
  EVM_RPC_URLS: z.string().optional(),
  /** Timeout of each chain request. */
  WALLET_SYNC_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60_000)
    .default(10_000),
  /** A wallet is synced again automatically at most this often. */
  WALLET_SYNC_INTERVAL_SECONDS: z.coerce.number().int().min(60).default(600),

  // Remote MCP access (#78, ADR 0003): OAuth authorization server for the
  // claude.ai / Claude app connectors. Off unless the literal "true": no
  // /api/oauth route is mounted and OAuth tokens are refused (kill switch).
  REMOTE_MCP_ENABLED: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  /** Public origin of the MCP adapter (`apps/mcp --http`): the OAuth issuer; the MCP endpoint is `<origin>/mcp`. */
  REMOTE_MCP_PUBLIC_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url().optional(),
  ),
  /** Comma-separated redirect URIs a client may register (exact match). Empty = the claude.ai / claude.com callbacks. */
  REMOTE_MCP_REDIRECT_URIS: z.string().optional(),

  /**
   * The document vault's directory (#789): one encrypted file per document,
   * under a folder per user. The Docker image sets `/data/documents` (a
   * volume); locally the git-ignored `data/documents` of the API's folder.
   */
  DOCUMENTS_DIR: z.string().min(1).default('data/documents'),
})

/**
 * Relying party settings for passkeys. The RP id must be the origin's host or
 * one of its parent domains, or every ceremony would fail in the browser:
 * refuse to boot instead.
 */
export function resolveWebauthn(values: {
  APP_URL: string
  WEBAUTHN_RP_ID?: string
  WEBAUTHN_ORIGIN?: string
  ADMIN_APP_URL?: string
}): { rpId: string; origin: string; origins: string[] } {
  const origin = new URL(values.WEBAUTHN_ORIGIN ?? values.APP_URL).origin
  const host = new URL(origin).hostname
  const rpId = values.WEBAUTHN_RP_ID ?? host
  const under = (name: string) => name === rpId || name.endsWith(`.${rpId}`)
  if (!under(host)) {
    throw new Error(
      `Invalid environment configuration:\n  - WEBAUTHN_RP_ID: must be the host of WEBAUTHN_ORIGIN (or APP_URL) or a parent domain of it`,
    )
  }
  const origins = [origin]
  if (values.ADMIN_APP_URL) {
    const admin = new URL(values.ADMIN_APP_URL).origin
    if (!under(new URL(admin).hostname)) {
      throw new Error(
        `Invalid environment configuration:\n  - ADMIN_APP_URL: its host must be under WEBAUTHN_RP_ID (${rpId}), or the admin's passkeys would not work there`,
      )
    }
    if (!origins.includes(admin)) origins.push(admin)
  }
  return { rpId, origin, origins }
}

function loadEnv() {
  const parsed = envSchema.safeParse(process.env)

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n')
    throw new Error(`Invalid environment configuration:\n${issues}`)
  }

  if (isProduction && !parsed.data.SMTP_HOST && !parsed.data.SMTP_OPTIONAL) {
    throw new Error(
      'Invalid environment configuration:\n  - SMTP_HOST: required when NODE_ENV=production (emails verify accounts, #567); set SMTP_OPTIONAL=true on a server that sends none on purpose (staging, previews)',
    )
  }

  if (
    Boolean(parsed.data.VAPID_PUBLIC_KEY) !==
    Boolean(parsed.data.VAPID_PRIVATE_KEY)
  ) {
    throw new Error(
      'Invalid environment configuration:\n  - VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY: set both or neither',
    )
  }
  // Encryption at rest (#569): the keyring is read again on first use;
  // checked here so that a missing or malformed key stops the boot.
  try {
    keyringFromEnv(process.env)
  } catch (error) {
    throw new Error(
      `Invalid environment configuration:\n  - ${(error as Error).message}`,
    )
  }
  const webauthn = resolveWebauthn(parsed.data)
  let remoteMcp: ReturnType<typeof resolveRemoteMcp>
  try {
    remoteMcp = resolveRemoteMcp({ ...parsed.data, isProduction })
  } catch (error) {
    throw new Error(
      `Invalid environment configuration:\n  - ${(error as Error).message}`,
    )
  }
  let rpcUrls: ReturnType<typeof evmRpcUrls>
  try {
    rpcUrls = evmRpcUrls(parsed.data.EVM_RPC_URLS)
  } catch (error) {
    throw new Error(
      `Invalid environment configuration:\n  - ${(error as Error).message}`,
    )
  }

  return {
    ...parsed.data,
    webauthn,
    /** Remote MCP access (#78): OAuth issuer, MCP resource, consent page. */
    remoteMcp,
    /** EVM JSON-RPC endpoint per chain (defaults + `EVM_RPC_URLS`). */
    evmRpcUrls: rpcUrls,
    JWT_SECRET: parsed.data.JWT_SECRET ?? randomBytes(32).toString('hex'),
    isProduction,
    /** #566: never off in production, whatever the variable says. */
    secondFactorRequired: isProduction || parsed.data.SECOND_FACTOR_REQUIRED,
    /** Whether emails can be sent (SMTP_HOST set; always true outside production, and in production unless SMTP_OPTIONAL). */
    smtpEnabled: Boolean(parsed.data.SMTP_HOST),
  }
}

export const env = loadEnv()
export type Env = typeof env
