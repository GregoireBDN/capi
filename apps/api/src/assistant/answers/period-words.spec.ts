import { describe, expect, it } from 'vitest'
import { missingWords, periodWords } from './period-words'

const TODAY = '2026-12-29'

describe('periodWords', () => {
  it.each([
    ['2026-12-01', '2026-12-19', 'du 1er au 19 décembre'],
    ['2026-11-28', '2026-12-04', 'du 28 novembre au 4 décembre'],
    ['2025-03-02', '2025-03-08', 'du 2 au 8 mars 2025'],
    ['2026-12-21', '2026-12-29', 'depuis le 21 décembre'],
  ])('says a month once: %s to %s', (from, to, said) => {
    expect(periodWords({ from, to, unit: 'span' }, TODAY)).toBe(said)
  })
})

/** Every date of an answer beside the others confused the owner (#1712). */
describe('missingWords', () => {
  it.each([
    ['2026-12-01', '2026-12-31', 'Après le 19, il manque votre relevé'],
    [
      '2026-01-01',
      '2026-12-31',
      'Après le 19 décembre, il manque votre relevé',
    ],
    [
      '2026-11-28',
      '2026-12-31',
      'Après le 19 décembre, il manque votre relevé',
    ],
  ])(
    'names the month when the days asked do not: %s to %s',
    (from, to, said) => {
      expect(missingWords('2026-12-19', { from, to }, TODAY)).toBe(said)
    },
  )
})
