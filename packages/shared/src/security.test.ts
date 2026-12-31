import { describe, expect, it } from 'vitest'
import {
  deviceKind,
  googleLinkWords,
  groupSecret,
  sameRecoveryKey,
  securityState,
  welcomeOffersRecoveryKey,
} from './security'

describe('securityState', () => {
  it('says the one thing to do, the closed data first', () => {
    const key = { hasKey: true, unlocked: false, recoveryKey: 'none' }
    expect(securityState(key)).toBe('locked')
    expect(securityState({ ...key, unlocked: true })).toBe('key')
    expect(
      securityState({ ...key, unlocked: true, recoveryKey: 'confirmed' }),
    ).toBe('ok')
    expect(securityState({ ...key, hasKey: false })).toBe('ok')
  })
})

describe('sameRecoveryKey', () => {
  it('ignores case, spaces, dashes and look-alike letters', () => {
    expect(sameRecoveryKey('ab0l-11 o', 'AB01-I10')).toBe(true)
    expect(sameRecoveryKey('AB01', 'AB02')).toBe(false)
  })
})

it('ends the welcome on the recovery key while none is kept (#1568)', () => {
  expect(
    welcomeOffersRecoveryKey({ unlocked: true, recoveryKey: 'none' }),
  ).toBe(true)
  expect(
    welcomeOffersRecoveryKey({ unlocked: true, recoveryKey: 'unconfirmed' }),
  ).toBe(true)
  expect(
    welcomeOffersRecoveryKey({ unlocked: true, recoveryKey: 'confirmed' }),
  ).toBe(false)
  expect(
    welcomeOffersRecoveryKey({ unlocked: false, recoveryKey: 'none' }),
  ).toBe(false)
  expect(welcomeOffersRecoveryKey(undefined)).toBe(false)
})

it('groups a secret by four', () => {
  expect(groupSecret('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP')
})

it('tells a phone from a tablet and a computer', () => {
  expect(deviceKind('Safari · iPhone')).toBe('phone')
  expect(deviceKind('Safari · iPad')).toBe('tablet')
  expect(deviceKind('Chrome · macOS')).toBe('computer')
  expect(deviceKind(null)).toBe('computer')
})

describe('googleLinkWords', () => {
  it('says the day Google was linked, in Paris', () => {
    // 23:30 UTC is already the next day in Paris.
    expect(googleLinkWords('2026-12-26T23:30:00Z')).toEqual({
      linked: true,
      state: 'Lié',
      about: 'depuis le 27 déc. 2026',
    })
  })

  it('says nothing is linked yet', () => {
    for (const none of [null, undefined])
      expect(googleLinkWords(none)).toMatchObject({
        linked: false,
        state: 'Pas encore lié',
      })
  })
})
