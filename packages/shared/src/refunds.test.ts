import { describe, expect, it } from 'vitest'
import { editTitleOf, isRefund, kindChoices } from './refunds'

describe('isRefund', () => {
  it('is money in filed in an expense category', () => {
    expect(isRefund({ amountCents: 2_500, kind: 'expense' })).toBe(true)
  })

  it('is never a spending, an income or a transfer', () => {
    expect(isRefund({ amountCents: -2_500, kind: 'expense' })).toBe(false)
    expect(isRefund({ amountCents: 2_500, kind: 'income' })).toBe(false)
    expect(isRefund({ amountCents: 2_500, kind: 'transfer' })).toBe(false)
  })
})

describe('kindChoices', () => {
  it('offers a refund, not an expense, for money in', () => {
    expect(kindChoices(true)).toEqual([
      { kind: 'income', label: 'Revenu', refund: false },
      { kind: 'expense', label: 'Remboursement', refund: true },
      { kind: 'transfer', label: 'Virement', refund: false },
    ])
  })

  it('keeps the usual three for money out', () => {
    expect(kindChoices(false).map(({ label }) => label)).toEqual([
      'Dépense',
      'Revenu',
      'Virement',
    ])
  })

  it('keeps only the kinds asked for', () => {
    expect(
      kindChoices(true, ['income', 'expense']).map(({ kind }) => kind),
    ).toEqual(['income', 'expense'])
  })
})

describe('editTitleOf', () => {
  it('names a refund as one', () => {
    expect(editTitleOf('expense', true)).toBe('Modifier le remboursement')
    expect(editTitleOf('expense', false)).toBe('Modifier la dépense')
    expect(editTitleOf('income', true)).toBe('Modifier le revenu')
  })
})
