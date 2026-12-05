import { describe, expect, it, vi } from 'vitest'
import {
  AlertCooldown,
  buildSecurityAlert,
  sendSecurityAlert,
} from './security-alerts'
import {
  SECURITY_SIGNAL_KINDS,
  type SecuritySignalKind,
} from './security-signals'

const T = Date.parse('2026-12-05T09:00:00Z')
const MINUTE = 60_000

function windowOf(
  counts: Partial<Record<SecuritySignalKind, number>>,
): Record<SecuritySignalKind, number> {
  return Object.fromEntries(
    SECURITY_SIGNAL_KINDS.map((kind) => [kind, counts[kind] ?? 0]),
  ) as Record<SecuritySignalKind, number>
}

describe('security alerts (#570)', () => {
  it('alerts on a threshold, then once an hour unless it grows tenfold', () => {
    const cooldown = new AlertCooldown()
    expect(cooldown.due(windowOf({ sign_in_failed: 19 }), T)).toEqual([])
    expect(cooldown.due(windowOf({ sign_in_failed: 20 }), T)).toEqual([
      'sign_in_failed',
    ])
    expect(
      cooldown.due(windowOf({ sign_in_failed: 150 }), T + 5 * MINUTE),
    ).toEqual([])
    expect(
      cooldown.due(windowOf({ sign_in_failed: 200 }), T + 6 * MINUTE),
    ).toEqual(['sign_in_failed'])
    expect(
      cooldown.due(windowOf({ sign_in_failed: 25 }), T + 67 * MINUTE),
    ).toEqual(['sign_in_failed'])
  })

  it('alerts at the first row-level security refusal or admin action', () => {
    const cooldown = new AlertCooldown()
    expect(
      cooldown.due(windowOf({ rls_refused: 1, admin_action: 1 }), T),
    ).toEqual(['admin_action', 'rls_refused'])
  })

  it('says the host, the counts and where to look, nothing else', () => {
    const alert = buildSecurityAlert(
      'capi.example.test',
      windowOf({ rls_refused: 1, unauthorized: 12 }),
      ['rls_refused'],
    )
    expect(alert).toEqual({
      title: 'Capi · capi.example.test : alerte sécurité',
      message: [
        '1 refus de la sécurité par ligne',
        'en 10 min.',
        'Aussi : 12 requêtes refusées (401).',
        'Que faire : docs/runbooks/incident.md',
      ].join('\n'),
      priority: 5,
      tags: ['rotating_light'],
    })
  })

  it('publishes to ntfy as JSON, the topic in the body', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }))
    const alert = buildSecurityAlert(
      'capi.example.test',
      windowOf({ forbidden: 30 }),
      ['forbidden'],
    )
    expect(
      await sendSecurityAlert(
        alert,
        { url: 'https://ntfy.example.test/capi-topic', token: 'tk_spec' },
        fetchImpl as unknown as typeof fetch,
      ),
    ).toBe(true)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe('https://ntfy.example.test/')
    expect(init.headers).toMatchObject({ authorization: 'Bearer tk_spec' })
    expect(JSON.parse(String(init.body))).toMatchObject({
      topic: 'capi-topic',
      title: alert.title,
      priority: 4,
    })
  })

  it('sends nothing without a channel and throws on a refusal', async () => {
    const alert = buildSecurityAlert('h', windowOf({ forbidden: 30 }), [
      'forbidden',
    ])
    const refused = vi.fn(async () => new Response('', { status: 403 }))
    expect(await sendSecurityAlert(alert, {}, refused as never)).toBe(false)
    expect(refused).not.toHaveBeenCalled()
    await expect(
      sendSecurityAlert(
        alert,
        { url: 'https://ntfy.example.test/t' },
        refused as never,
      ),
    ).rejects.toThrow('ntfy answered 403')
  })
})
