import { describe, expect, it } from 'vitest'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { accountsOf, newDraft, newKey, shortcutsOf } from './draft'
import type { Draft } from './draft'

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
    const said = (draft: Pick<Draft, 'kind' | 'direction'>) =>
      shortcutsOf(
        categories,
        {
          items: [
            { label: 'Boulangerie', categoryId: 'b' },
            { label: 'Prime', categoryId: 'salaire' },
          ],
          categoryIds: ['c', 'b'],
        },
        draft,
      ).map(({ label, category: { id } }) => label ?? id)
    expect(said({ kind: 'expense', direction: 'out' })).toEqual([
      'Boulangerie',
      'c',
      'b',
      'a',
    ])
    // Money in shows every category under them (#1834).
    expect(said({ kind: 'income', direction: 'in' })).toEqual([
      'Boulangerie',
      'Prime',
    ])
  })
})

describe('accountsOf', () => {
  const accounts = [
    account('checking'),
    account('savings', '2026-01-01T00:00:00Z'),
    account('meal_voucher'),
    account('gift_card'),
    account('brokerage'),
    account('crypto'),
  ]
  const entry = { kind: 'expense', accountId: null, toAccountId: null } as const
  const types = (paid: CategoryDto | undefined) =>
    accountsOf(accounts, entry, paid).accountChoices.map(({ type }) => type)

  it('offers meal vouchers for food only', () => {
    expect(types(category('groceries'))).toEqual([
      'checking',
      'meal_voucher',
      'gift_card',
    ])
    expect(types(category('fuel'))).toEqual(['checking', 'gift_card'])
    expect(types(undefined)).toEqual(['checking', 'gift_card'])
  })

  it('keeps the account tapped while it is offered, else the current one', () => {
    const on = (accountId: string, slug: string) =>
      accountsOf(accounts, { ...entry, accountId }, category(slug)).account?.id
    expect(on('meal_voucher', 'groceries')).toBe('meal_voucher')
    expect(on('meal_voucher', 'fuel')).toBe('checking')
  })

  it('sends a transfer to any other open account but a card or crypto', () => {
    const transfer = {
      ...entry,
      kind: 'transfer' as const,
      toAccountId: 'brokerage',
    }
    const { accountChoices, toChoices, toAccount } = accountsOf(
      accounts,
      transfer,
      undefined,
    )
    expect(accountChoices.map(({ type }) => type)).toEqual(['checking'])
    expect(toChoices.map(({ type }) => type)).toEqual(['brokerage'])
    expect(toAccount?.id).toBe('brokerage')
  })
})

it('names each addition with a UUID of its own', () => {
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/
  expect(newKey()).toMatch(uuid)
  expect(newKey()).not.toBe(newKey())
})

describe('newDraft', () => {
  it('is an expense out of no account', () => {
    expect(newDraft('2026-12-24')).toMatchObject({
      kind: 'expense',
      direction: 'out',
      accountId: null,
    })
  })

  it('starts on the account and kind of the page it opens from', () => {
    expect(
      newDraft('2026-12-24', { accountId: 'card', kind: 'income' }),
    ).toMatchObject({ kind: 'income', direction: 'in', accountId: 'card' })
  })
})
