import { describe, expect, it } from 'vitest'
import {
  balanceSummary,
  balanceWords,
  comparedMonthName,
  comparisonTotals,
  inCommonWords,
  monthColumns,
  onlyInCapiLine,
  rowsToAdd,
  tileLetters,
} from './source-comparison'

const month = (both: number, onlyInSource: number, onlyInCapi: number) => ({
  month: '2026-12',
  both,
  onlyInSource,
  onlyInCapi,
  balanceGapCents: null,
})

describe('an account beside its new source', () => {
  it('adds the months up', () => {
    expect(comparisonTotals([month(30, 6, 2), month(54, 1, 0)])).toEqual({
      both: 84,
      onlyInSource: 7,
      onlyInCapi: 2,
    })
    expect(comparisonTotals([])).toEqual({
      both: 0,
      onlyInSource: 0,
      onlyInCapi: 0,
    })
  })

  it('says what both sides share', () => {
    expect(inCommonWords(1)).toBe('1 opération en commun')
    expect(inCommonWords(122)).toBe('122 opérations en commun')
  })

  it('gives each month a column, oldest first, the most common one full', () => {
    const months = [
      { ...month(27, 0, 0), month: '2026-12' },
      { ...month(54, 0, 0), month: '2026-11' },
    ]
    expect(monthColumns(months)).toEqual([
      { month: '2026-11', label: 'Nov.', both: 54, share: 1 },
      { month: '2026-12', label: 'Déc.', both: 27, share: 0.5 },
    ])
    // Nothing in common: no division by zero.
    expect(monthColumns([month(0, 3, 0)])[0].share).toBe(0)
  })

  it('takes the first letters of a tile, each once', () => {
    expect(
      tileLetters(['Pain Test', 'pharmacie', 'Épicerie', '4 Vents']),
    ).toEqual(['P', 'É', '4'])
    expect(tileLetters(['Alpha', 'Bravo', 'Charlie', 'Delta'])).toHaveLength(3)
    expect(tileLetters(['***'])).toEqual([])
  })

  it('keeps the rows the comparison counts as only at the source', () => {
    const row = (bookingDate: string, status: string, manualMatch = null) => ({
      bookingDate,
      status,
      manualMatch,
    })
    const added = row('2026-12-04', 'new')
    expect(
      rowsToAdd(
        [
          added,
          row('2026-12-05', 'duplicate'),
          { ...added, manualMatch: { id: 'typed' } },
          // A month Capi knew nothing of is not compared.
          row('2026-10-04', 'new'),
        ],
        [month(3, 1, 0)],
      ),
    ).toEqual([added])
  })

  it('says the balance in a word, over the months that know it', () => {
    const gap = (balanceGapCents: number | null) => ({
      ...month(1, 0, 0),
      balanceGapCents,
    })
    expect(balanceSummary([gap(0), gap(null)])).toEqual({
      months: [gap(0)],
      agrees: true,
      words: 'Juste',
    })
    expect(balanceSummary([gap(0), gap(-700)]).words).toBe('1 écart')
    expect(balanceSummary([gap(3), gap(-700)])).toMatchObject({
      agrees: false,
      words: '2 écarts',
    })
    expect(balanceSummary([gap(null)]).months).toEqual([])
  })

  it('says the year of a month only when it is another one', () => {
    expect(comparedMonthName('2026-12', '2026')).toBe('Décembre')
    expect(comparedMonthName('2025-12', '2026')).toBe('Décembre 2025')
  })

  it('says whether the balance agrees', () => {
    expect(balanceWords(0)).toBe('Juste')
    expect(balanceWords(-1240)).toBe('Écart de 12,40\u00a0€')
    expect(balanceWords(1240)).toBe('Écart de 12,40\u00a0€')
  })

  it('says where an operation only in Capi comes from', () => {
    const on = (origin: 'imported' | 'typed' | 'captured') =>
      onlyInCapiLine({ bookingDate: '2026-12-09', origin }, '2026')
    expect(on('imported')).toBe('9 déc.')
    expect(on('typed')).toBe('9 déc. · À la main')
    expect(on('captured')).toBe('9 déc. · Au téléphone')
  })
})
