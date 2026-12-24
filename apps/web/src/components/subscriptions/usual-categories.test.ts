import { describe, expect, it } from 'vitest'
import type { CategoryDto } from '#/api/types.gen'
import { usualCategoryIds } from './usual-categories'

describe('usualCategoryIds', () => {
  /** Synthetic categories only. */
  const category = (slug: string, kind: CategoryDto['kind'] = 'expense') => ({
    id: slug,
    slug,
    name: slug,
    kind,
    color: null,
    icon: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    archivedAt: null,
  })
  const categories = [
    category('groceries'),
    category('subscriptions'),
    category('leisure'),
    category('rent'),
    category('salary', 'income'),
  ]

  it('offers the usual categories of the direction, in their order', () => {
    expect(usualCategoryIds(categories, 'debit')).toEqual([
      'subscriptions',
      'rent',
    ])
    expect(usualCategoryIds(categories, 'credit')).toEqual(['salary'])
  })
})
