import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { MoneyDirection } from '@capi/shared/manual-entry'
import type { TransactionKind } from '#/api/types.gen'
import { useManualDefaults } from './manual-checks'

/** What « Ajouter » fills in by itself for this kind and sign. */
function defaultCategory(kind: TransactionKind, direction: MoneyDirection) {
  let chosen = ''
  renderHook(() =>
    useManualDefaults({
      active: true,
      fields: { kind, direction },
      defaultCategoryId: 'most-used',
      cashAccounts: [],
      set: {
        categoryId: (update) => {
          chosen = update(chosen)
        },
        accountId: vi.fn(),
      },
    }),
  )
  return chosen
}

describe('the category an entry by hand starts with', () => {
  it('is the most used one for a spending', () => {
    expect(defaultCategory('expense', 'out')).toBe('most-used')
  })

  it('is none for a refund: which spending it pays back is asked (#1834)', () => {
    expect(defaultCategory('expense', 'in')).toBe('')
  })

  it('is none for a revenue, which may go to the review queue', () => {
    expect(defaultCategory('income', 'in')).toBe('')
  })
})
