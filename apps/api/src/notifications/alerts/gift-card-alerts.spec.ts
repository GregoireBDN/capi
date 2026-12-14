import { describe, expect, it } from 'vitest'
import { assertSafeMessage } from '../notification-text'
import { expiringMessage } from './gift-card-alerts'

const item = (days: number, name: string | null = 'Carte Noël') => ({
  subject: `00000000-0000-0000-0000-000000000001:2027-03-31`,
  name,
  url: '/accounts/00000000-0000-0000-0000-000000000001',
  days,
})

describe('gift card expiry notice (#941)', () => {
  it('names the card and when, never an amount', () => {
    const message = expiringMessage([item(14)])
    expect(message).toEqual({
      title: 'Carte cadeau',
      body: 'Carte Noël expire dans 14 jours',
      url: '/accounts/00000000-0000-0000-0000-000000000001',
    })
    expect(() => assertSafeMessage(message)).not.toThrow()
    expect(expiringMessage([item(1)]).body).toBe('Carte Noël expire demain')
    expect(expiringMessage([item(0, null)]).body).toBe(
      'Ta carte cadeau expire ce soir',
    )
  })

  it('counts several cards', () => {
    expect(expiringMessage([item(3), item(9)])).toEqual({
      title: 'Cartes cadeaux',
      body: '2 cartes cadeaux expirent bientôt',
      url: '/accounts',
    })
  })
})
