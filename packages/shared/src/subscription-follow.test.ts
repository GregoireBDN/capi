import { describe, expect, it } from 'vitest'
import {
  choiceOf,
  followLabel,
  PAY_PERIODS,
  periodLabel,
  periodMonthlyCents,
  periodOf,
  periodOfKey,
  periodKey,
  periodsWith,
  prepaidMonthlyCents,
} from './subscription-follow'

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
    expect(followLabel({ cadence: null, termMonths: 24 })).toBe(
      'Tous les 2 ans',
    )
  })

  it('asks one question: how often it is paid', () => {
    expect(PAY_PERIODS.map(periodLabel)).toEqual([
      'Chaque semaine',
      'Chaque mois',
      'Tous les 3 mois',
      'Chaque année',
      'Tous les 2 ans',
      'Tous les 3 ans',
    ])
    expect(periodLabel(6)).toBe('Tous les 6 mois')
    expect(periodLabel(60)).toBe('Tous les 5 ans')
  })

  it('says what each period comes to a month', () => {
    expect(periodMonthlyCents(9_900, 'weekly')).toBe(42_900)
    expect(periodMonthlyCents(9_900, 'monthly')).toBe(9_900)
    expect(periodMonthlyCents(9_900, 3)).toBe(3_300)
    expect(periodMonthlyCents(9_900, 12)).toBe(825)
    expect(periodMonthlyCents(9_900, 24)).toBe(412)
  })

  it('keeps an unusual term among the choices, in order', () => {
    expect(periodsWith(null)).toEqual(PAY_PERIODS)
    expect(periodsWith(12)).toEqual(PAY_PERIODS)
    expect(periodsWith(6)).toEqual(['weekly', 'monthly', 3, 6, 12, 24, 36])
    expect(periodsWith(12, ['weekly', 'monthly'])).toEqual([
      'weekly',
      'monthly',
      12,
    ])
  })

  it('goes from a choice to its period and back', () => {
    expect(periodOf({ cadence: null, termMonths: null })).toBeNull()
    for (const period of PAY_PERIODS) {
      expect(periodOf(choiceOf(period))).toBe(period)
      expect(periodOfKey(periodKey(period))).toBe(period)
    }
  })
})
