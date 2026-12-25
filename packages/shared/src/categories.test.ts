import { describe, expect, it } from 'vitest'
import {
  categoryChanges,
  categoryInUse,
  categoryRefusal,
  describeUsage,
  kindLocked,
  moveTargets,
  pickableCategories,
} from './categories'

function category(
  id: string,
  archivedAt: string | null,
): { id: string; archivedAt: string | null } {
  return { id, archivedAt }
}

describe('pickableCategories', () => {
  const active = category('active', null)
  const archived = category('archived', '2026-10-01T00:00:00.000Z')

  it('hides archived categories', () => {
    expect(pickableCategories([active, archived])).toEqual([active])
    expect(pickableCategories([active, archived], null)).toEqual([active])
  })

  it('keeps the archived category currently selected', () => {
    expect(pickableCategories([active, archived], 'archived')).toEqual([
      active,
      archived,
    ])
  })
})

describe('describeUsage', () => {
  it('joins the counts in French', () => {
    expect(
      describeUsage({
        transactions: 1,
        rules: 2,
        budgets: 1,
        recurringItems: 3,
      }),
    ).toBe('1 opération, 2 règles, 1 objectif de budget et 3 abonnements')
    expect(
      describeUsage({
        transactions: 0,
        rules: 0,
        budgets: 2,
        recurringItems: 0,
      }),
    ).toBe('2 objectifs de budget')
  })
})

describe('deleting a category', () => {
  const none = { transactions: 0, rules: 0, budgets: 0, recurringItems: 0 }

  it('asks where its content goes only when something uses it', () => {
    expect(categoryInUse(none)).toBe(false)
    expect(categoryInUse({ ...none, rules: 1 })).toBe(true)
  })

  it('offers the other categories of its kind still in use', () => {
    const all = [
      { id: 'c1', kind: 'expense', archivedAt: null },
      { id: 'c2', kind: 'expense', archivedAt: null },
      { id: 'c3', kind: 'expense', archivedAt: '2026-10-01T00:00:00.000Z' },
      { id: 'c4', kind: 'income', archivedAt: null },
    ] as const
    expect(moveTargets(all, all[0]).map(({ id }) => id)).toEqual(['c2'])
  })

  it('locks the type while operations or budgets use it, or nothing is known', () => {
    expect(kindLocked(undefined)).toBe(true)
    expect(kindLocked({ ...none, budgets: 1 })).toBe(true)
    expect(kindLocked({ ...none, rules: 3 })).toBe(false)
  })
})

describe('categoryChanges', () => {
  const saved = {
    name: 'Courses',
    kind: 'expense',
    color: null,
    icon: 'tag',
  } as const

  it('sends only what changed', () => {
    expect(
      categoryChanges(saved, { ...saved, color: '#2a78d6', name: 'Marché' }),
    ).toEqual({ name: 'Marché' })
    expect(
      categoryChanges(saved, { ...saved, color: '#e34948', icon: null }),
    ).toEqual({ color: '#e34948', icon: null })
  })
})

describe('categoryRefusal', () => {
  it('tells a name taken from a category in use', () => {
    expect(
      categoryRefusal({ status: 409, apiMessage: 'name already exists' }),
    ).toBe('Une catégorie porte déjà ce nom.')
    expect(categoryRefusal({ status: 409, apiMessage: null })).toBe(
      'Cette catégorie est utilisée : choisissez où déplacer ses opérations.',
    )
    expect(categoryRefusal({ status: 500, apiMessage: null })).toBeNull()
  })
})
