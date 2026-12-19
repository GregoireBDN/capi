import { describe, expect, it } from 'vitest'
import { guessSubscriptionKind } from './kind-guess'
import { subscriptionKindOf } from './subscription-kinds'

const guess = (name: string, icon: string | null = null) =>
  guessSubscriptionKind({ name, icon })

describe('guessSubscriptionKind (#1226)', () => {
  it('knows well-known subscriptions by their logo', () => {
    expect(guess('Netflix Premium')).toBe('entertainment')
    expect(guess('PAYPAL *SPOTIFY')).toBe('music')
    expect(guess('Notion')).toBe('productivity')
    expect(guess('iCloud+')).toBe('cloud')
  })

  it('knows a few names and words without a logo', () => {
    expect(guess('Basic-Fit')).toBe('sport')
    expect(guess('Disney+')).toBe('entertainment')
    expect(guess('Le Monde')).toBe('press')
    expect(guess('Google One')).toBe('cloud')
  })

  it('follows the logo the owner chose', () => {
    expect(guess('Abonnement famille', 'brand:deezer')).toBe('music')
  })

  it('guesses nothing for an unknown name', () => {
    expect(guess('Assurance habitation')).toBeUndefined()
  })
})

describe('subscriptionKindOf', () => {
  it('prefers the owner’s kind, else the guess, else « Autre »', () => {
    expect(
      subscriptionKindOf({
        name: 'Netflix',
        icon: null,
        subscriptionKind: 'other',
      }),
    ).toBe('other')
    expect(
      subscriptionKindOf({
        name: 'Netflix',
        icon: null,
        subscriptionKind: null,
      }),
    ).toBe('entertainment')
    expect(
      subscriptionKindOf({
        name: 'Zorglub',
        icon: null,
        subscriptionKind: null,
      }),
    ).toBe('other')
  })
})
