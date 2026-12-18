import { describe, expect, it } from 'vitest'
import { securityScore } from './security-score'

describe('securityScore (#1097)', () => {
  it('counts everything in place', () => {
    expect(
      securityScore({ hasKey: true, unlocked: true, recoveryKey: 'confirmed' }),
    ).toEqual({ done: 5, total: 5 })
  })

  it('misses the recovery key not kept', () => {
    expect(
      securityScore({ hasKey: true, unlocked: true, recoveryKey: 'none' }),
    ).toEqual({ done: 4, total: 5 })
  })

  it('misses both while the data is closed here', () => {
    expect(
      securityScore({ hasKey: true, unlocked: false, recoveryKey: 'none' }),
    ).toEqual({ done: 3, total: 5 })
  })

  it('has three safeguards without a data key', () => {
    expect(
      securityScore({ hasKey: false, unlocked: false, recoveryKey: 'none' }),
    ).toEqual({ done: 3, total: 3 })
  })
})
