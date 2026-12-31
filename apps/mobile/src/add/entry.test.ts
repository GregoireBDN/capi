import { describe, expect, it } from 'vitest'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { newDraft } from './draft'
import type { Draft } from './draft'
import { addingOf, cardFor, readEntry } from './entry'
import type { Lists } from './entry'

/** Synthetic data only. */
const account = (type: AccountDto['type'], balanceCents = 0) =>
  ({ id: type, name: type, type, archivedAt: null, balanceCents }) as AccountDto
const category = (id: string, kind: CategoryDto['kind']) =>
  ({ id, slug: id, name: id, kind, archivedAt: null }) as CategoryDto

const lists: Lists = {
  categories: [
    category('groceries', 'expense'),
    category('salary', 'income'),
    category('meal_vouchers', 'income'),
  ],
  accounts: [
    account('checking'),
    account('savings'),
    account('meal_voucher'),
    account('gift_card', 1_000),
  ],
  sharedOn: true,
  voucherPaidCents: 0,
  sharedCategories: [],
}
const draft = (change: Partial<Draft>): Draft => ({
  ...newDraft('2026-03-10'),
  ...change,
})
const lea = { contactId: null, name: 'Léa' }

describe('readEntry', () => {
  it('asks an expense for an amount and a category', () => {
    expect(readEntry(draft({}), lists).ready).toEqual([false, true, false])
    const entry = readEntry(
      draft({ amount: '12,50', categoryId: 'groceries' }),
      lists,
    )
    expect(entry.cents).toBe(1250)
    expect(entry.ready).toEqual([true, true, true])
    expect(entry.account?.type).toBe('checking')
  })

  it('lets an income wait without a category once that was chosen, with a label', () => {
    const income = { kind: 'income', direction: 'in', amount: '50' } as const
    expect(readEntry(draft(income), lists).ready[0]).toBe(false)
    const waiting = readEntry(draft({ ...income, picked: true }), lists)
    expect(waiting.ready).toEqual([true, true, false])
    expect(waiting.labelMissing).toBe(true)
    expect(
      readEntry(draft({ ...income, picked: true, label: 'Vente' }), lists)
        .ready[2],
    ).toBe(true)
  })

  it('asks a transfer where it goes, never a category', () => {
    const transfer = {
      kind: 'transfer',
      amount: '100',
      label: 'Épargne',
    } as const
    const entry = readEntry(draft(transfer), lists)
    expect(entry.categoryMissing).toBe(false)
    expect(entry.ready).toEqual([true, false, true])
    const placed = readEntry(
      draft({ ...transfer, toAccountId: 'savings' }),
      lists,
    )
    expect(placed.ready[1]).toBe(true)
    expect(addingOf(draft(transfer), placed, 'key-12345').transferTo).toEqual({
      accountId: 'savings',
      type: 'savings',
    })
  })

  it('refuses more than the meal vouchers’ day or a gift card holds', () => {
    const paid = { amount: '20', categoryId: 'groceries' }
    const voucher = draft({ ...paid, accountId: 'meal_voucher' })
    expect(readEntry(voucher, lists).over).toBe(false)
    expect(readEntry(voucher, { ...lists, voucherPaidCents: 1_000 }).over).toBe(
      true,
    )
    const gift = readEntry(draft({ ...paid, accountId: 'gift_card' }), lists)
    expect(gift.limit).toEqual({ capCents: 1_000, paidCents: 0, daily: false })
    expect(gift.ready[1]).toBe(false)
  })

  it('counts my part of what someone else paid, with no account', () => {
    const bill = draft({ amount: '30', categoryId: 'groceries', payer: lea })
    const entry = readEntry(bill, lists)
    expect(entry.myPart).toBe(1500)
    expect(entry.limit).toBeNull()
    expect(entry.ready).toEqual([true, true, true])
    const adding = addingOf(bill, entry, 'key-12345')
    expect(adding.paidBy).toMatchObject({ partCents: 1500, monthly: false })
    const typed = draft({ ...bill, partPeople: null, partTyped: '40' })
    expect(readEntry(typed, lists).shareError).toBe(true)
  })

  it('starts « Chaque mois » next month when asked', () => {
    const monthly = draft({
      amount: '30',
      categoryId: 'groceries',
      payer: lea,
      monthly: true,
      startsNext: true,
    })
    const entry = readEntry(monthly, lists)
    expect(entry.monthly).toBe(true)
    expect(entry.later).toBe('2026-04-10')
  })

  it('forgets who paid when shared expenses are off', () => {
    const entry = readEntry(
      draft({ amount: '30', categoryId: 'groceries', payer: lea }),
      { ...lists, sharedOn: false },
    )
    expect(entry.payer).toBeNull()
    expect(entry.canShare).toBe(false)
  })
})

describe('cardFor', () => {
  it('puts a meal-voucher credit on its card', () => {
    expect(cardFor(lists.categories[2], lists.accounts)?.type).toBe(
      'meal_voucher',
    )
    expect(cardFor(lists.categories[1], lists.accounts)).toBeUndefined()
  })
})

describe('an expense in a shared category (#1879)', () => {
  const part = (over = {}) => ({
    contactId: 'camille',
    contactName: 'Camille',
    bps: 4_000,
    usual: true,
    from: '2026-03-01',
    ...over,
  })
  const sharing: Lists = {
    ...lists,
    sharedCategories: [
      { category: { id: 'groceries' }, parts: [part()], ownBps: 6_000 },
    ],
  }
  const groceries = { amount: '64', categoryId: 'groceries' } as const
  const read = (change: Partial<Draft>) => {
    const own = draft({ ...groceries, ...change })
    const entry = readEntry(own, sharing)
    return { entry, sent: addingOf(own, entry, 'key') }
  }

  it('is shared as its category, and sends nothing for it', () => {
    const { entry, sent } = read({})
    expect(entry.split.by).toBe('category')
    expect(entry.split.share).toMatchObject({
      people: [{ contactId: 'camille', name: 'Camille' }],
      texts: ['25,60'],
    })
    expect(entry.ready).toEqual([true, true, true])
    expect(sent).toMatchObject({ share: null, justForMe: false })
  })

  it('is kept out by « Juste pour moi »', () => {
    const { entry, sent } = read({ justForMe: true })
    expect(entry.split.by).toBe('mine')
    expect(sent).toMatchObject({ share: null, justForMe: true })
  })

  it('goes to the people chosen by hand first', () => {
    const { entry, sent } = read({
      share: { people: [lea], mode: 'equal', texts: [] },
    })
    expect(entry.split.by).toBe('hand')
    expect(sent.share?.people).toEqual([lea])
    expect(sent.justForMe).toBe(false)
  })

  it('is nobody’s before the category was shared, nor in another one', () => {
    expect(read({ date: '2026-02-20' }).entry.split.usual).toBeNull()
    // « Juste pour moi » left on by another category says nothing here.
    const { entry, sent } = read({
      categoryId: 'other',
      justForMe: true,
      picked: true,
    })
    expect(entry.split.usual).toBeNull()
    expect(sent.justForMe).toBe(false)
  })
})
