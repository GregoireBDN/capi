import { describe, expect, it } from 'vitest'
import {
  accountState,
  barAt,
  firstShownBar,
  onlyBank,
  yearBars,
} from './statement-year'
import type { ImportItem } from './statements'

/** Synthetic data only. */
const item = (
  start: string,
  end: string,
  status: ImportItem['status'] = 'committed',
): ImportItem => ({
  id: start,
  accountId: 'a',
  accountName: 'Compte test',
  fileName: 'export.csv',
  status,
  periodStart: start,
  periodEnd: end,
  createdAt: `${end}T09:00:00Z`,
  committedAt: status === 'committed' ? `${end}T09:00:00Z` : null,
})

describe('the bars of the year', () => {
  const months = [
    { month: '2026-09', operations: 0 },
    { month: '2026-10', operations: 1 },
    { month: '2026-11', operations: 4 },
    { month: '2026-12', operations: 0 },
  ]

  it('names each month and counts it, the fullest one as tall as can be', () => {
    expect(yearBars(months)).toEqual([
      {
        month: '2026-09',
        name: 'Septembre',
        operations: 0,
        words: 'opération en septembre',
        share: 0,
      },
      {
        month: '2026-10',
        name: 'Octobre',
        operations: 1,
        words: 'opération en octobre',
        share: 0.25,
      },
      {
        month: '2026-11',
        name: 'Novembre',
        operations: 4,
        words: 'opérations en novembre',
        share: 1,
      },
      {
        month: '2026-12',
        name: 'Décembre',
        operations: 0,
        words: 'opération en décembre',
        share: 0,
      },
    ])
  })

  it('has none without an operation', () => {
    expect(yearBars(months.map((m) => ({ ...m, operations: 0 })))).toEqual([])
  })

  it('first names the last month with something', () => {
    expect(firstShownBar(yearBars(months))).toBe(2)
  })

  it('finds the bar under the finger, never past the ends', () => {
    expect(barAt(0, 120, 12)).toBe(0)
    expect(barAt(35, 120, 12)).toBe(3)
    expect(barAt(-20, 120, 12)).toBe(0)
    expect(barAt(500, 120, 12)).toBe(11)
    expect(barAt(5, 0, 12)).toBe(0)
  })
})

describe('an account’s card', () => {
  const today = '2026-12-10'
  const say = (imports: ImportItem[], gaps = 0) =>
    accountState({ imports }, today, gaps)

  it('is up to date once nothing lacks', () => {
    expect(say([item('2026-10-01', '2026-11-30')])).toEqual({
      words: 'À jour',
      tone: 'good',
      asks: false,
    })
  })

  it('names the month or the two that lack, counts more', () => {
    const now = item('2026-11-01', '2026-11-30')
    expect(say([item('2026-09-01', '2026-09-30'), now])).toEqual({
      words: 'Octobre manque',
      tone: 'late',
      asks: true,
    })
    expect(say([item('2026-08-01', '2026-08-31'), now]).words).toBe(
      'Septembre et octobre manquent',
    )
    expect(say([item('2026-07-01', '2026-07-31'), now]).words).toBe(
      '3 mois manquent',
    )
  })

  it('says a preview waits before what lacks: it may hold it', () => {
    expect(
      say([
        item('2026-10-01', '2026-10-31', 'pending'),
        item('2026-08-01', '2026-08-31'),
      ]).words,
    ).toBe('Relevé à vérifier')
  })

  it('counts the balance gaps once no month lacks', () => {
    const imports = [item('2026-10-01', '2026-11-30')]
    expect(say(imports, 1).words).toBe('1 écart de solde')
    expect(say(imports, 2)).toMatchObject({ asks: false, tone: 'late' })
  })

  it('asks for a first statement', () => {
    expect(say([])).toEqual({ words: 'Aucun relevé', tone: 'none', asks: true })
  })
})

describe('the bank of the accounts', () => {
  it('is named only when every account is there', () => {
    const at = (institution: string | null) => ({ institution })
    expect(onlyBank([at('CIC'), at('CIC')])).toBe('CIC')
    expect(onlyBank([at('CIC'), at('BoursoBank')])).toBeNull()
    expect(onlyBank([at('CIC'), at(null)])).toBeNull()
    expect(onlyBank([at(null)])).toBeNull()
    expect(onlyBank([])).toBeNull()
  })
})
