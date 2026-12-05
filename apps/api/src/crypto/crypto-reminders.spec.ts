import { describe, expect, it } from 'vitest'
import { isSafeNotificationText } from '#/notifications/notification-text'
import { NOTIFICATION_KINDS } from '#/notifications/notification-kinds'
import { pricesReminder, walletsReminder } from './crypto-reminders'
import type { Quote } from './valuation'

/** « Placements et crypto » (#726): synthetic prices and account ids. */

// Saturday 5 December 2026, 19:00 Paris.
const NOW = new Date('2026-12-05T18:00:00Z')
const quote = (fetchedAt: string, source: Quote['source'] = 'provider') => ({
  priceEur: '1.5',
  fetchedAt: new Date(fetchedAt),
  source,
})

describe('crypto reminders', () => {
  it('are off by default, checked with the digest', () => {
    for (const kind of ['crypto_prices_stale', 'wallet_sync_failed']) {
      expect(NOTIFICATION_KINDS[kind]).toMatchObject({
        family: 'investments',
        live: true,
        atDigest: true,
        defaultEnabled: false,
      })
    }
  })

  it('says nothing while the prices are under three days old', () => {
    expect(
      pricesReminder(
        [
          quote('2026-12-03T09:00:00Z'),
          quote('2026-11-01T09:00:00Z', 'manual'),
        ],
        NOW,
      ),
    ).toEqual({ occurrence: 'fresh', message: null })
  })

  it('names the day of the oldest late price, once per episode', () => {
    const late = pricesReminder(
      [quote('2026-12-04T09:00:00Z'), quote('2026-11-30T08:00:00Z')],
      NOW,
    )
    expect(late).toEqual({
      occurrence: 'late:2026-11-30',
      message: {
        title: 'Prix crypto en retard',
        body: 'Dernière mise à jour lundi',
        url: '/crypto',
      },
    })
    // A week later: the date instead of the day; same episode.
    const older = pricesReminder(
      [quote('2026-11-30T08:00:00Z')],
      new Date('2026-12-09T18:00:00Z'),
    )
    expect(older).toMatchObject({
      occurrence: 'late:2026-11-30',
      message: { body: 'Dernière mise à jour le 30 novembre' },
    })
  })

  it('tells of the wallets whose sync failed, without their names', () => {
    expect(walletsReminder([])).toEqual({ occurrence: 'synced', message: null })
    const one = walletsReminder(['b0000000-0000-4000-8000-000000000001'])
    expect(one).toMatchObject({
      message: {
        title: 'Portefeuille non synchronisé',
        body: 'Un portefeuille n’a pas pu se mettre à jour',
        url: '/accounts/b0000000-0000-4000-8000-000000000001',
      },
    })
    const two = walletsReminder([
      'b0000000-0000-4000-8000-000000000002',
      'b0000000-0000-4000-8000-000000000001',
    ])
    expect(two).toMatchObject({
      message: {
        body: '2 portefeuilles n’ont pas pu se mettre à jour',
        url: '/crypto',
      },
    })
    // Same wallets in another order: the same episode; a new one: another.
    const occurrence = (outcome: unknown) =>
      (outcome as { occurrence: string }).occurrence
    expect(
      occurrence(
        walletsReminder([
          'b0000000-0000-4000-8000-000000000001',
          'b0000000-0000-4000-8000-000000000002',
        ]),
      ),
    ).toBe(occurrence(two))
    expect(occurrence(one)).not.toBe(occurrence(two))
    expect(occurrence(two).length).toBeLessThanOrEqual(40)
    for (const outcome of [one, two]) {
      const { message } = outcome as {
        message: { title: string; body: string }
      }
      expect(isSafeNotificationText(message.title + message.body)).toBe(true)
    }
  })
})
