import { describe, expect, it } from 'vitest'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { amountText, newKey, payingAccounts, shortcutsOf } from './draft'

const category = (id: string, more: Partial<CategoryDto> = {}) =>
  ({
    id,
    name: id,
    slug: id,
    kind: 'expense',
    archivedAt: null,
    ...more,
  }) as CategoryDto

const account = (type: AccountDto['type'], archivedAt: string | null = null) =>
  ({ id: type, type, archivedAt }) as AccountDto

describe('shortcutsOf', () => {
  it('puts usual labels first, then the most used categories', () => {
    const categories = [
      category('a'),
      category('b'),
      category('c'),
      category('salaire', { kind: 'income' }),
      category('vieux', { archivedAt: '2026-01-01T00:00:00Z' }),
    ]
    const { shortcuts, all } = shortcutsOf(categories, {
      items: [
        { label: 'Boulangerie', categoryId: 'b' },
        { label: 'Prime', categoryId: 'salaire' },
      ],
      categoryIds: ['c', 'b'],
    })
    expect(all.map(({ id }) => id)).toEqual(['c', 'b', 'a'])
    expect(shortcuts.map((s) => s.label ?? s.category.id)).toEqual([
      'Boulangerie',
      'c',
      'b',
      'a',
    ])
  })
})

describe('payingAccounts', () => {
  const accounts = [
    account('checking'),
    account('savings', '2026-01-01T00:00:00Z'),
    account('meal_voucher'),
    account('crypto'),
  ]
  const types = (paid: CategoryDto | undefined) =>
    payingAccounts(accounts, paid).map(({ type }) => type)

  it('offers meal vouchers for food only', () => {
    expect(types(category('groceries'))).toEqual(['checking', 'meal_voucher'])
    expect(types(category('fuel'))).toEqual(['checking'])
    expect(types(undefined)).toEqual(['checking'])
  })
})

it('names each addition with a UUID of its own', () => {
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/
  expect(newKey()).toMatch(uuid)
  expect(newKey()).not.toBe(newKey())
})

describe('amountText', () => {
  it('cleans the text of the field', () => {
    expect(amountText('1 234.5')).toBe('1234,5')
    expect(amountText('007')).toBe('7')
    expect(amountText('0,5')).toBe('0,5')
    expect(amountText('0')).toBe('0')
    expect(amountText('')).toBe('')
  })

  it('refuses what is not an amount', () => {
    expect(amountText('12a')).toBeNull()
    expect(amountText('99999999')).toBeNull()
  })
})
