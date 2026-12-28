import { describe, expect, it } from 'vitest'
import {
  deviceKind,
  googleLinkWords,
  groupSecret,
  offersRecoveryKey,
  sameRecoveryKey,
  secondStepWays,
  securityScore,
  securityState,
  welcomeOffersRecoveryKey,
} from './security'

describe('securityScore', () => {
  it('counts three safeguards without a data key', () => {
    expect(
      securityScore({ hasKey: false, unlocked: false, recoveryKey: 'none' }),
    ).toEqual({ done: 3, total: 3 })
  })
  it('adds the open data and the kept recovery key', () => {
    expect(
      securityScore({ hasKey: true, unlocked: true, recoveryKey: 'none' }),
    ).toEqual({ done: 4, total: 5 })
    expect(
      securityScore({ hasKey: true, unlocked: true, recoveryKey: 'confirmed' }),
    ).toEqual({ done: 5, total: 5 })
  })
})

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

describe('offersRecoveryKey', () => {
  const open = { unlocked: true, recoveryKey: 'none' }
  it('offers a key never typed back, once the data is open', () => {
    expect(
      offersRecoveryKey({ dataKey: open, offered: false, welcome: false }),
    ).toBe(true)
    expect(
      offersRecoveryKey({
        dataKey: { unlocked: true, recoveryKey: 'unconfirmed' },
        offered: false,
        welcome: false,
      }),
    ).toBe(true)
  })
  it('never offers it over the welcome, nor while it waits', () => {
    expect(
      offersRecoveryKey({ dataKey: open, offered: false, welcome: true }),
    ).toBe(false)
  })
  it('offers it once a visit', () => {
    expect(
      offersRecoveryKey({ dataKey: open, offered: true, welcome: false }),
    ).toBe(false)
  })
  it('offers nothing while the data is closed, unread or the key kept', () => {
    for (const dataKey of [
      undefined,
      { unlocked: false, recoveryKey: 'none' },
      { unlocked: true, recoveryKey: 'confirmed' },
    ]) {
      expect(
        offersRecoveryKey({ dataKey, offered: false, welcome: false }),
      ).toBe(false)
    }
  })
})

it('ends the welcome on the recovery key while none is kept (#1568)', () => {
  expect(
    welcomeOffersRecoveryKey({ unlocked: true, recoveryKey: 'none' }),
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

it('counts the ways through the second step', () => {
  expect(secondStepWays(false, 0)).toBe(1)
  expect(secondStepWays(true, 2)).toBe(3)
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
