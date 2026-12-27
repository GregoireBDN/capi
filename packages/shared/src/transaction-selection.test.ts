import { describe, expect, it } from 'vitest'
import {
  bulkKeys,
  describeBulkChange,
  NO_SELECTION,
  restoreBody,
  restoreRequests,
  selectFrom,
  startSelecting,
  tickAll,
  tickRow,
} from './transaction-selection'

const row = (id: string, over: object = {}) => ({
  id,
  categoryId: null as string | null,
  ruleId: null as string | null,
  kind: 'expense' as const,
  isOneOff: false,
  needsReview: false,
  counterpartAccountId: null as string | null,
  ...over,
})

describe('selecting', () => {
  it('starts with the row of a long press ticked', () => {
    const selection = selectFrom(NO_SELECTION, 'a')
    expect(selection.selecting).toBe(true)
    expect([...selection.selected]).toEqual(['a'])
  })

  it('ticks and unticks a row, and ends with the last one unticked', () => {
    let selection = selectFrom(NO_SELECTION, 'a')
    selection = tickRow(selection, 'b', true)
    expect([...selection.selected]).toEqual(['a', 'b'])
    selection = tickRow(selection, 'a', false)
    expect(selection.selecting).toBe(true)
    selection = tickRow(selection, 'b', false)
    expect(selection).toEqual({ selecting: false, selected: new Set() })
  })

  it('goes on with nothing ticked after « Sélectionner » and the box', () => {
    let selection = startSelecting(NO_SELECTION)
    expect(selection.selecting).toBe(true)
    selection = tickAll(selection, ['a', 'b'], true)
    expect(selection.selected.size).toBe(2)
    selection = tickAll(selection, ['a', 'b'], false)
    expect(selection).toEqual({ selecting: true, selected: new Set() })
  })

  it('never changes the selection it is given', () => {
    const before = selectFrom(NO_SELECTION, 'a')
    tickRow(before, 'b', true)
    expect([...before.selected]).toEqual(['a'])
    expect(NO_SELECTION.selected.size).toBe(0)
  })
})

describe('bulkKeys', () => {
  it('lets « Type » act only when no ticked operation has a category (#368)', () => {
    expect(bulkKeys([row('a'), row('b')]).kind).toBe(true)
    expect(bulkKeys([row('a'), row('b', { categoryId: 'c1' })]).kind).toBe(
      false,
    )
  })

  it('takes « Exceptionnelle » off only when all carry it', () => {
    expect(bulkKeys([row('a', { isOneOff: true }), row('b')]).allOneOff).toBe(
      false,
    )
    expect(
      bulkKeys([row('a', { isOneOff: true }), row('b', { isOneOff: true })])
        .allOneOff,
    ).toBe(true)
  })

  it('lets « Revue » act when one waits', () => {
    expect(bulkKeys([row('a'), row('b')]).review).toBe(false)
    expect(bulkKeys([row('a'), row('b', { needsReview: true })]).review).toBe(
      true,
    )
  })
})

describe('describeBulkChange', () => {
  it('says what was done to how many', () => {
    expect(
      describeBulkChange(3, { categoryId: 'c1' }, { name: 'Courses' }),
    ).toBe('3 opérations classées dans « Courses »')
    expect(describeBulkChange(1, { kind: 'income' }, undefined)).toBe(
      'Type « Revenu » appliqué à 1 opération',
    )
    expect(describeBulkChange(2, { isOneOff: true }, undefined)).toBe(
      '2 opérations marquées exceptionnelles',
    )
    expect(describeBulkChange(1, { isOneOff: false }, undefined)).toBe(
      '1 opération n’est plus exceptionnelle',
    )
    expect(describeBulkChange(2, { needsReview: false }, undefined)).toBe(
      '2 opérations validées',
    )
    expect(describeBulkChange(1, { needsReview: true }, undefined)).toBe(
      '1 opération remise à revoir',
    )
  })
})

describe('restoring', () => {
  it('puts a rule categorization back with its rule', () => {
    expect(restoreBody(row('a', { categoryId: 'c1', ruleId: 'r1' }))).toEqual({
      categoryId: 'c1',
      ruleId: 'r1',
      kind: 'expense',
      isOneOff: false,
      needsReview: false,
    })
    expect(restoreBody(row('a', { ruleId: 'r1' }))).not.toHaveProperty('ruleId')
  })

  it('groups identical restores into one bulk update', () => {
    const requests = restoreRequests([
      row('a'),
      row('b'),
      row('c', { needsReview: true }),
    ])
    expect(requests.map(({ ids, oneByOne }) => ({ ids, oneByOne }))).toEqual([
      { ids: ['a', 'b'], oneByOne: false },
      { ids: ['c'], oneByOne: true },
    ])
  })

  it('restores transfers one by one, with their link', () => {
    const transfer = { kind: 'transfer' as const, counterpartAccountId: 'acc' }
    const [request] = restoreRequests([row('a', transfer), row('b', transfer)])
    expect(request.oneByOne).toBe(true)
    expect(request.body.counterpartAccountId).toBe('acc')
    expect(request.ids).toEqual(['a', 'b'])
  })
})
