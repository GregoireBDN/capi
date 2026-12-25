import { describe, expect, it } from 'vitest'
import {
  deviceKind,
  groupSecret,
  sameRecoveryKey,
  secondStepWays,
  securityScore,
  securityState,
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
