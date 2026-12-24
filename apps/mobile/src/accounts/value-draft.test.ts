import { describe, expect, it } from 'vitest'
import { valueDraft } from './value-draft'

describe('valueDraft', () => {
  it('starts a new value empty, on today', () => {
    expect(valueDraft(undefined, '2026-12-24')).toEqual({
      date: '2026-12-24',
      amount: '',
      sign: 'in',
      note: '',
    })
  })

  it('opens a value on what it holds, the sign apart', () => {
    expect(
      valueDraft(
        { date: '2026-11-30', valueCents: -12_50, note: null },
        '2026-12-24',
      ),
    ).toEqual({ date: '2026-11-30', amount: '12,50', sign: 'out', note: '' })
  })
})
