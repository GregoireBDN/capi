import { describe, expect, it } from 'vitest'
import {
  freeCategories,
  heldByPlan,
  planDraftOf,
  planSince,
  planStartName,
  usualOf,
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

describe('what a plan’s month already holds', () => {
  const month = {
    month: '2026-12',
    items: [{ categoryId: 'fun', spentCents: 56_00 }],
    unbudgeted: {
      categoryCount: 1,
      top: [{ categoryId: 'gifts', spentCents: 40_00 }],
    },
    income: {
      items: [
        { categoryId: 'pay', receivedCents: 2_100_00 },
        { categoryId: 'rent', receivedCents: null },
      ],
    },
  }
  const held = (
    kind: 'expense' | 'income',
    categoryId: string | undefined,
    from = '2026-12',
  ) => heldByPlan(month, { kind, categoryId, from })

  it('reads what was spent, with a budget or without', () => {
    expect(held('expense', 'fun')).toBe(56_00)
    expect(held('expense', 'gifts')).toBe(40_00)
    expect(held('expense', 'other')).toBe(0)
  })
  it('says nothing of a category past the biggest ones', () => {
    const unbudgeted = { ...month.unbudgeted, categoryCount: 6 }
    expect(
      heldByPlan(
        { ...month, unbudgeted },
        { kind: 'expense', categoryId: 'other', from: '2026-12' },
      ),
    ).toBeNull()
  })
  it('reads what was received, none for an income without a plan', () => {
    expect(held('income', 'pay')).toBe(2_100_00)
    expect(held('income', 'rent')).toBe(0)
    expect(held('income', 'gift')).toBeNull()
  })
  it('says nothing of an amount that starts later, nor of no category', () => {
    expect(held('expense', 'fun', '2027-01')).toBeNull()
    expect(held('expense', undefined)).toBeNull()
  })
})

describe('what a category usually is', () => {
  it('offers the average, never a plan already in effect', () => {
    const items = [
      { categoryId: 'fun', suggestedCents: 49_00 },
      { categoryId: 'pay', suggestedCents: 1, currentPlannedCents: 1 },
      { categoryId: 'aid', suggestedCents: 90_00, currentPlannedCents: null },
    ]
    expect(usualOf(items, 'fun')).toBe(49_00)
    expect(usualOf(items, 'pay')).toBeNull()
    expect(usualOf(items, 'aid')).toBe(90_00)
    expect(usualOf(undefined, 'fun')).toBeNull()
  })
})
