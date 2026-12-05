import {
  ALERT_COOLDOWN_MINUTES,
  SECURITY_SIGNAL_KINDS,
  SECURITY_SIGNAL_RULES,
  type SecuritySignalKind,
  WINDOW_MINUTES,
} from './security-signals'

/**
 * The owner's security alerts (#570): what to send, when, and where. An
 * alert holds the server's host name, counts and the French name of each
 * kind (`SECURITY_SIGNAL_RULES`), never anything about a user.
 *
 * Where: an ntfy topic (`SECURITY_ALERT_URL`, self-hosted or ntfy.sh with a
 * secret topic name, optional `SECURITY_ALERT_TOKEN`); the ntfy app puts it
 * on the owner's phone. Unset, the alert is a log line only.
 */
export interface SecurityAlert {
  title: string
  message: string
  priority: 3 | 4 | 5
  tags: string[]
}

const MINUTE_MS = 60_000
/** Past its cooldown, a kind alerts again at once if it grew this much. */
const ESCALATION_FACTOR = 10

/** Which kinds alert now, each at most once an hour (unless it explodes). */
export class AlertCooldown {
  private readonly last = new Map<
    SecuritySignalKind,
    { at: number; count: number }
  >()

  due(
    window: Record<SecuritySignalKind, number>,
    now = Date.now(),
  ): SecuritySignalKind[] {
    const due: SecuritySignalKind[] = []
    for (const kind of SECURITY_SIGNAL_KINDS) {
      const count = window[kind]
      if (count < SECURITY_SIGNAL_RULES[kind].threshold) continue
      const last = this.last.get(kind)
      const quiet =
        last &&
        now - last.at < ALERT_COOLDOWN_MINUTES * MINUTE_MS &&
        count < last.count * ESCALATION_FACTOR
      if (quiet) continue
      this.last.set(kind, { at: now, count })
      due.push(kind)
    }
    return due
  }
}

/** The alert for the kinds that are due, the others' counts as context. */
export function buildSecurityAlert(
  host: string,
  window: Record<SecuritySignalKind, number>,
  due: SecuritySignalKind[],
): SecurityAlert {
  const line = (kind: SecuritySignalKind) =>
    `${window[kind]} ${SECURITY_SIGNAL_RULES[kind].label}`
  const others = SECURITY_SIGNAL_KINDS.filter(
    (kind) => !due.includes(kind) && window[kind] > 0,
  )
  const lines = [
    ...due.map(line),
    `en ${WINDOW_MINUTES} min.`,
    ...(others.length > 0 ? [`Aussi : ${others.map(line).join(', ')}.`] : []),
    'Que faire : docs/runbooks/incident.md',
  ]
  const priority = Math.max(
    ...due.map((kind) => SECURITY_SIGNAL_RULES[kind].priority),
  ) as SecurityAlert['priority']
  return {
    title: `Capi · ${host} : alerte sécurité`,
    message: lines.join('\n'),
    priority,
    tags: ['rotating_light'],
  }
}

export interface AlertChannel {
  url?: string
  token?: string
}

/**
 * Publishes to ntfy as JSON (titles in UTF-8, which headers can't carry):
 * POST to the server with the topic in the body. Throws on a refusal; the
 * caller logs the status only.
 */
export async function sendSecurityAlert(
  alert: SecurityAlert,
  channel: AlertChannel,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!channel.url) return false
  const url = new URL(channel.url)
  const segments = url.pathname.split('/').filter(Boolean)
  const topic = segments.pop()
  if (!topic) throw new Error('SECURITY_ALERT_URL names no topic')
  const server = `${url.origin}/${segments.join('/')}`
  const response = await fetchImpl(server, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(channel.token ? { authorization: `Bearer ${channel.token}` } : {}),
    },
    body: JSON.stringify({ topic, ...alert }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`ntfy answered ${response.status}`)
  return true
}
