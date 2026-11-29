import { describe, expect, it } from 'vitest'
import type { ImportSummaryDto } from '#/api'
import { coverageMonths } from './import-coverage'
import { committedSummary } from './test-fixtures'

function committed(start: string, end: string): ImportSummaryDto {
  return { ...committedSummary, periodStart: start, periodEnd: end }
}

const shape = (imports: ImportSummaryDto[], today: string, count = 6) =>
  coverageMonths(imports, today, count).map((m) => `${m.month}:${m.coverage}`)

describe('coverageMonths', () => {
  it('marks months before the first import as before, and nothing missing', () => {
    expect(shape([], '2026-11-29', 3)).toEqual([
      '2026-09:before',
      '2026-10:before',
      '2026-11:current',
    ])
  })

  it('reads full, partial, missing and the current month', () => {
    const imports = [
      committed('2026-06-02', '2026-07-30'),
      // August missing, September from the 15th.
      committed('2026-09-15', '2026-10-31'),
      committed('2026-11-01', '2026-11-20'),
    ]
    expect(shape(imports, '2026-11-29')).toEqual([
      '2026-06:full',
      '2026-07:full',
      '2026-08:gap',
      '2026-09:partial',
      '2026-10:full',
      '2026-11:partial',
    ])
  })

  it('joins statements a few days apart and ignores pending imports', () => {
    const imports = [
      committed('2026-09-01', '2026-09-24'),
      committed('2026-09-29', '2026-10-31'),
      { ...committed('2026-12-01', '2026-12-31'), status: 'pending' as const },
    ]
    expect(shape(imports, '2026-12-10', 4)).toEqual([
      '2026-09:full',
      '2026-10:full',
      '2026-11:gap',
      '2026-12:current',
    ])
  })

  it('crosses a year', () => {
    expect(
      shape([committed('2025-12-01', '2026-01-31')], '2026-02-03', 3),
    ).toEqual(['2025-12:full', '2026-01:full', '2026-02:current'])
  })
})
