import type { FastifyInstance } from 'fastify'

/**
 * What the security monitoring counts (#570): sign-in failures and locks,
 * second-step failures, access changes, admin actions, refused requests
 * (401, 403, 429), ids of another user's rows, row-level security refusals
 * and server errors. Counts per kind only: never a user, an address, an
 * email, a label or an amount, so an alert or a log line built from them
 * says nothing about anyone's data.
 *
 * One process-wide counter (`securitySignals`), fed from wherever the event
 * happens (auth, the exception filter, the owner scope, a Fastify hook) and
 * read every minute by `SecurityAlertsJob`, which alerts the owner when a
 * kind passes its threshold in the last {@link WINDOW_MINUTES} minutes.
 */

export const SECURITY_SIGNAL_KINDS = [
  'sign_in_failed',
  'sign_in_locked',
  'second_step_failed',
  'access_changed',
  'admin_action',
  'unauthorized',
  'forbidden',
  'rate_limited',
  'foreign_id',
  'rls_refused',
  'server_error',
] as const
export type SecuritySignalKind = (typeof SECURITY_SIGNAL_KINDS)[number]

/** The sliding window the thresholds apply to. */
export const WINDOW_MINUTES = 10
/** A kind that alerted stays quiet this long, unless it grows tenfold. */
export const ALERT_COOLDOWN_MINUTES = 60

export interface SecuritySignalRule {
  /** Alert when the window holds at least this many. */
  threshold: number
  /** French, plural, after the count (« 23 échecs de connexion »). */
  label: string
  /** ntfy priority: 3 default, 4 high, 5 urgent. */
  priority: 3 | 4 | 5
}

/**
 * The thresholds, per {@link WINDOW_MINUTES} minutes. One user, a few
 * friends: a handful of wrong passwords or expired sessions is normal; a
 * row-level security refusal or an id of someone else's row never is.
 */
export const SECURITY_SIGNAL_RULES: Record<
  SecuritySignalKind,
  SecuritySignalRule
> = {
  // A wrong password or an unknown address (#565 locks each address at 10).
  sign_in_failed: {
    threshold: 20,
    label: 'échecs de connexion',
    priority: 4,
  },
  // An address reached its 10th attempt and is locked (#565).
  sign_in_locked: { threshold: 1, label: 'comptes bloqués', priority: 4 },
  second_step_failed: {
    threshold: 10,
    label: 'codes de 2e étape faux',
    priority: 4,
  },
  // A passkey, an authenticator, the password, recovery codes, an access
  // token or a remote MCP connection added or changed (#726's events).
  access_changed: {
    threshold: 5,
    label: 'changements d’accès',
    priority: 3,
  },
  // One line of the admin journal (#560): the admin is the owner, so any
  // action he did not make is the alert.
  admin_action: { threshold: 1, label: 'actions admin', priority: 3 },
  // Expired sessions answer 401 before their renewal: only a flood counts.
  unauthorized: {
    threshold: 150,
    label: 'requêtes refusées (401)',
    priority: 3,
  },
  forbidden: { threshold: 20, label: 'requêtes interdites (403)', priority: 4 },
  rate_limited: {
    threshold: 30,
    label: 'requêtes freinées (429)',
    priority: 4,
  },
  // A path named a row that is not the caller's (#558's second lock).
  foreign_id: {
    threshold: 5,
    label: 'identifiants d’un autre utilisateur',
    priority: 4,
  },
  // Postgres refused a row (42501): a bug or an attack, never normal.
  rls_refused: {
    threshold: 1,
    label: 'refus de la sécurité par ligne',
    priority: 5,
  },
  server_error: {
    threshold: 20,
    label: 'erreurs serveur (5xx)',
    priority: 3,
  },
}

const MINUTE_MS = 60_000

/** Counts per minute, kept {@link WINDOW_MINUTES} minutes. */
export class SecuritySignals {
  private readonly minutes = new Map<number, Map<SecuritySignalKind, number>>()

  record(kind: SecuritySignalKind, now = Date.now()): void {
    const minute = Math.floor(now / MINUTE_MS)
    let counts = this.minutes.get(minute)
    if (!counts) {
      counts = new Map()
      this.minutes.set(minute, counts)
      this.prune(minute)
    }
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }

  /** Each kind's count over the last {@link WINDOW_MINUTES} minutes. */
  window(now = Date.now()): Record<SecuritySignalKind, number> {
    const current = Math.floor(now / MINUTE_MS)
    this.prune(current)
    const totals = Object.fromEntries(
      SECURITY_SIGNAL_KINDS.map((kind) => [kind, 0]),
    ) as Record<SecuritySignalKind, number>
    for (const [minute, counts] of this.minutes) {
      if (minute <= current - WINDOW_MINUTES) continue
      for (const [kind, n] of counts) totals[kind] += n
    }
    return totals
  }

  /** Forgets everything (specs). */
  reset(): void {
    this.minutes.clear()
  }

  private prune(current: number): void {
    for (const minute of this.minutes.keys()) {
      if (minute <= current - WINDOW_MINUTES) this.minutes.delete(minute)
    }
  }
}

/** The process's counter. */
export const securitySignals = new SecuritySignals()

/** Counts one event; never throws (monitoring never breaks a request). */
export function recordSecuritySignal(kind: SecuritySignalKind): void {
  try {
    securitySignals.record(kind)
  } catch {
    // Nothing: a lost count is better than a failed request.
  }
}

/** The kind a response status counts as, if any. */
export function signalOfStatus(status: number): SecuritySignalKind | null {
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 429) return 'rate_limited'
  if (status >= 500) return 'server_error'
  return null
}

/** Postgres' insufficient_privilege, which row-level security raises. */
const RLS_REFUSED_CODE = '42501'

/** Whether an error, or one of its causes, is a row-level security refusal. */
export function isRowSecurityRefusal(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 5 && current; depth++) {
    if (
      typeof current === 'object' &&
      (current as { code?: unknown }).code === RLS_REFUSED_CODE
    )
      return true
    current = (current as { cause?: unknown }).cause
  }
  return false
}

/**
 * Counts every 401, 403, 429 and 5xx answer, whoever sent it (a guard, the
 * throttler, the same-origin check, the exception filter).
 */
export function registerSecuritySignals(fastify: FastifyInstance): void {
  fastify.addHook('onResponse', (_request, reply, done) => {
    const kind = signalOfStatus(reply.statusCode)
    if (kind) recordSecuritySignal(kind)
    done()
  })
}
