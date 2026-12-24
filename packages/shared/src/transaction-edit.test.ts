import { describe, expect, it } from 'vitest'
import { fieldChanges, fieldsOf, signedCents } from './transaction-edit'
import type { EditedRow } from './transaction-edit'

const BANK: EditedRow = {
  kind: 'expense',
  amountCents: -1250,
  categoryId: 'groceries',
  category: { name: 'Courses' },
  bookingDate: '2026-03-04',
  rawLabel: 'CB FAKEMART',
  accountId: 'checking',
  isOneOff: false,
  needsReview: true,
  note: null,
  manual: false,
  paidByContactName: null,
}
const MANUAL: EditedRow = { ...BANK, manual: true, rawLabel: 'Courses' }

describe('the editor’s fields', () => {
  it('shows a transaction, its default label left empty', () => {
    expect(fieldsOf(MANUAL)).toEqual({
      kind: 'expense',
      direction: 'out',
      amount: '12,50',
      categoryId: 'groceries',
      date: '2026-03-04',
      label: '',
      accountId: 'checking',
      isOneOff: false,
      needsReview: true,
      note: '',
    })
    expect(fieldsOf({ ...MANUAL, rawLabel: 'Marché' }).label).toBe('Marché')
    // A bank row's label is the bank's.
    expect(fieldsOf(BANK).label).toBe('')
  })

  it('signs the amount by its direction', () => {
    const fields = fieldsOf(BANK)
    expect(signedCents(fields)).toBe(-1250)
    expect(signedCents({ ...fields, direction: 'in' })).toBe(1250)
    expect(signedCents({ ...fields, amount: 'abc' })).toBeNull()
  })

  it('sends nothing when nothing changed', () => {
    const was = fieldsOf(BANK)
    expect(fieldChanges(BANK, was, { ...was, note: '  ' })).toEqual({
      changes: {},
    })
  })

  it('changes a bank row’s category, flags and note only', () => {
    const was = fieldsOf(BANK)
    expect(
      fieldChanges(BANK, was, {
        ...was,
        categoryId: 'restaurants',
        amount: '99',
        date: '2026-03-05',
        isOneOff: true,
        needsReview: false,
        note: ' midi ',
      }),
    ).toEqual({
      changes: {
        categoryId: 'restaurants',
        isOneOff: true,
        needsReview: false,
        note: 'midi',
      },
    })
  })

  it('sends the kind with « Sans catégorie »', () => {
    const was = fieldsOf(BANK)
    expect(
      fieldChanges(BANK, was, { ...was, categoryId: '', kind: 'income' }),
    ).toEqual({ changes: { categoryId: null, kind: 'income' } })
    const none = fieldsOf({ ...BANK, categoryId: null, category: null })
    expect(
      fieldChanges(BANK, none, { ...none, kind: 'transfer' }).changes,
    ).toEqual({ kind: 'transfer' })
  })

  it('changes every field of a transaction entered by hand', () => {
    const was = fieldsOf(MANUAL)
    expect(
      fieldChanges(MANUAL, was, {
        ...was,
        amount: '20',
        date: '2026-03-05',
        label: ' Marché ',
        accountId: 'savings',
        needsReview: false,
      }),
    ).toEqual({
      manual: {
        amountCents: 2000,
        direction: 'out',
        bookingDate: '2026-03-05',
        label: 'Marché',
        accountId: 'savings',
      },
      changes: { needsReview: false },
    })
  })

  it('keeps the account of what a contact paid', () => {
    const paid = { ...MANUAL, paidByContactName: 'Sam' }
    const was = fieldsOf(paid)
    expect(fieldChanges(paid, was, { ...was, accountId: 'savings' })).toEqual({
      changes: {},
    })
  })
})
