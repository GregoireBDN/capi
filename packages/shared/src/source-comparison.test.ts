import { describe, expect, it } from 'vitest'
import {
  balanceWords,
  comparedMonthName,
  comparisonNames,
  comparisonSpoken,
  comparisonTotals,
  onlyInCapiLine,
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

  it('names the new source: the bank, or the file', () => {
    const bank = { source: 'bank_connection', fileName: 'Banque test' }
    const file = { source: 'cic_csv', fileName: 'releve.csv' }
    expect(comparisonNames(bank).onlyInSource).toBe('Que chez Banque test')
    expect(comparisonNames(file).onlyInSource).toBe('Que dans le fichier')
    expect(comparisonSpoken(month(3, 2, 1), comparisonNames(bank))).toBe(
      'Que chez Banque test : 2, les deux : 3, que dans Capi : 1',
    )
  })

  it('says the year of a month only when it is another one', () => {
    expect(comparedMonthName('2026-12', '2026')).toBe('Décembre')
    expect(comparedMonthName('2025-12', '2026')).toBe('Décembre 2025')
  })

  it('says whether the balance agrees, nothing when unknown', () => {
    expect(balanceWords(0)).toBe('Solde juste')
    expect(balanceWords(-1240)).toBe('Écart de 12,40\u00a0€')
    expect(balanceWords(1240)).toBe('Écart de 12,40\u00a0€')
    expect(balanceWords(null)).toBeNull()
  })

  it('says where an operation only in Capi comes from', () => {
    const on = (origin: 'imported' | 'typed' | 'captured') =>
      onlyInCapiLine({ bookingDate: '2026-12-09', origin }, '2026')
    expect(on('imported')).toBe('9 déc.')
    expect(on('typed')).toBe('9 déc. · À la main')
    expect(on('captured')).toBe('9 déc. · Au téléphone')
  })
})
