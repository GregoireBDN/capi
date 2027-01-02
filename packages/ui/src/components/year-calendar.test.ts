import { describe, expect, it } from 'vitest'
import { shortMonthName } from './year-calendar'

describe('shortMonthName', () => {
  it('names every month the same way, without a dot', () => {
    expect(['2026-01', '2026-08', '2027-12'].map(shortMonthName)).toEqual([
      'Janv',
      'Août',
      'Déc',
    ])
  })
})
