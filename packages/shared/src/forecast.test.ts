import { describe, expect, it } from 'vitest'
import {
  isProjectedAccount,
  parseThreshold,
  thresholdToInput,
} from './forecast'

describe('parseThreshold', () => {
  it('reads the unsigned amount into cents with its sign', () => {
    expect(parseThreshold('150', 'in')).toBe(15_000)
    expect(parseThreshold('1 000,5 €', 'in')).toBe(100_050)
    expect(parseThreshold('200,50', 'out')).toBe(-20_050)
    expect(parseThreshold('0', 'out')).toBe(0)
    expect(parseThreshold('abc', 'in')).toBeNull()
    expect(parseThreshold('1,234', 'in')).toBeNull()
    expect(parseThreshold('', 'out')).toBeNull()
    expect(parseThreshold('1000000001', 'out')).toBeNull()
  })

  it('prints cents back unsigned, with their sign', () => {
    expect(thresholdToInput(-20_050)).toEqual({ amount: '200,50', sign: 'out' })
    expect(thresholdToInput(15_000)).toEqual({ amount: '150', sign: 'in' })
  })
})

describe('isProjectedAccount', () => {
  it('projects only imported bank accounts still open', () => {
    const account = { type: 'checking', balanceOnly: false, archivedAt: null }
    expect(isProjectedAccount(account)).toBe(true)
    expect(isProjectedAccount({ ...account, type: 'savings' })).toBe(true)
    expect(isProjectedAccount({ ...account, balanceOnly: true })).toBe(false)
    expect(isProjectedAccount({ ...account, type: 'brokerage' })).toBe(false)
    expect(
      isProjectedAccount({ ...account, archivedAt: '2026-01-01T00:00:00Z' }),
    ).toBe(false)
  })
})
