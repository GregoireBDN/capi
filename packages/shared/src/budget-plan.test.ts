import { describe, expect, it } from 'vitest'
import {
  freeCategories,
  planDraftOf,
  planSince,
  planStartName,
} from './budget-plan'

describe('a plan’s draft', () => {
  it('starts empty for a new plan', () => {
    expect(planDraftOf({ kind: 'expense', month: '2026-12' })).toEqual({
      category: null,
      amount: '',
      from: '2026-12',
      note: '',
      tracked: false,
    })
  })
  it('opens on the plan in effect', () => {
    const category = { id: 'c', name: 'Courses', color: null, icon: null }
    expect(
      planDraftOf({
        kind: 'expense',
        month: '2026-12',
        category,
        amountCents: 15000,
        note: 'serré',
        tracked: true,
      }),
    ).toEqual({
      category,
      amount: '150',
      from: '2026-12',
      note: 'serré',
      tracked: true,
    })
  })
})

describe('the month a plan starts', () => {
  it('is said in full', () => {
    expect(planSince('2027-01')).toBe('à partir de janvier 2027')
    expect(planSince('2027-04')).toBe('à partir d’avril 2027')
  })
  it('is short on the form, with its year only when it is another one', () => {
    expect(planStartName('2026-12', '2026-12')).toBe('déc.')
    expect(planStartName('2027-01', '2026-12')).toBe('janv. 27')
  })
})

describe('the categories a new plan can take', () => {
  const categories = [
    { id: 'v', name: 'Voyages', kind: 'expense' },
    { id: 'c', name: 'Courses', kind: 'expense' },
    { id: 'e', name: 'Énergie', kind: 'expense' },
    { id: 'a', name: 'Ancienne', kind: 'expense', archivedAt: '2026-01-01' },
    { id: 's', name: 'Salaire', kind: 'income' },
    { id: 't', name: 'Virements', kind: 'transfer' },
  ]
  it('leaves out the planned and archived ones, by name', () => {
    const free = freeCategories(categories, ['c'])
    expect(free.expense.map((c) => c.name)).toEqual(['Énergie', 'Voyages'])
    expect(free.income.map((c) => c.name)).toEqual(['Salaire'])
  })
})
