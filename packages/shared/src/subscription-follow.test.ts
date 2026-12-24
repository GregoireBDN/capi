import { describe, expect, it } from 'vitest'
import { followLabel, prepaidMonthlyCents } from './subscription-follow'

describe('following an expense', () => {
  it('spreads a prepaid payment half to even, like the API', () => {
    expect(prepaidMonthlyCents(18_000, 24)).toBe(750)
    expect(prepaidMonthlyCents(9_999, 24)).toBe(417)
    expect(prepaidMonthlyCents(108, 24)).toBe(4)
    expect(prepaidMonthlyCents(132, 24)).toBe(6)
  })

  it('names the choice in a few words', () => {
    expect(followLabel({ cadence: null, termMonths: null })).toBe('Non')
    expect(followLabel({ cadence: 'weekly', termMonths: null })).toBe(
      'Chaque semaine',
    )
    expect(followLabel({ cadence: null, termMonths: 24 })).toBe('24 mois')
  })
})
