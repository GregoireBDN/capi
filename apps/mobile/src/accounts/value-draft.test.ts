import { describe, expect, it } from 'vitest'
import { valueDraft } from './value-draft'

describe('valueDraft', () => {
  it('starts a new value empty, on today', () => {
    expect(valueDraft(undefined, '2026-12-24')).toEqual({
      date: '2026-12-24',
      amount: '',
      sign: 'in',
      note: '',
      invested: '',
    })
  })

  it('opens a value on what it holds, the sign apart', () => {
    expect(
      valueDraft(
        { date: '2026-11-30', valueCents: -12_50, note: null },
        '2026-12-24',
      ),
    ).toEqual({
      date: '2026-11-30',
      amount: '12,50',
      sign: 'out',
      note: '',
      invested: '',
    })
  })

  it('carries the invested amount of an investment’s value', () => {
    expect(valueDraft(undefined, '2026-12-24', 1_380_000).invested).toBe(
      '13800',
    )
    expect(
      valueDraft(
        {
          date: '2026-11-30',
          valueCents: 1_500_000,
          note: null,
          contributionsCents: 1_250_050,
        },
        '2026-12-24',
        1_380_000,
      ).invested,
    ).toBe('12500,50')
  })
})
