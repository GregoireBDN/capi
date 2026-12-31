import { describe, expect, it } from 'vitest'
import { categoryChoices } from './category-choices'

const category = (id: string, kind: 'expense' | 'income' = 'expense') => ({
  id,
  kind,
  archivedAt: null as string | null,
})
const CATEGORIES = [
  category('home'),
  category('food'),
  category('out'),
  category('gifts'),
  category('pay', 'income'),
]
const HABITS = {
  items: [{ label: 'Café Fictif', categoryId: 'out' }],
  categoryIds: ['food', 'gifts', 'out'],
}
const ids = (given: Partial<Parameters<typeof categoryChoices>[0]>) =>
  categoryChoices({
    label: 'Marché test',
    categoryId: null,
    kind: 'expense',
    habits: HABITS,
    categories: CATEGORIES,
    ...given,
  }).map(({ id }) => id)

describe('categoryChoices (#1868)', () => {
  it('proposes the most used ones', () => {
    expect(ids({})).toEqual(['food', 'gifts', 'out'])
  })

  it('puts the merchant’s usual category first, whatever its accents', () => {
    expect(ids({ label: 'CAFE FICTIF' })).toEqual(['out', 'food', 'gifts'])
  })

  it('puts the category it already has before all', () => {
    expect(ids({ categoryId: 'home', label: 'Café Fictif' })).toEqual([
      'home',
      'out',
      'food',
    ])
  })

  it('fills up with the others when little is known yet', () => {
    expect(ids({ habits: undefined })).toEqual(['home', 'food', 'out'])
    expect(ids({ kind: 'income' })).toEqual(['pay'])
  })

  it('leaves an archived category out', () => {
    const categories = CATEGORIES.map((c) =>
      c.id === 'food' ? { ...c, archivedAt: '2026-01-01' } : c,
    )
    expect(ids({ categories })).toEqual(['gifts', 'out', 'home'])
  })
})
