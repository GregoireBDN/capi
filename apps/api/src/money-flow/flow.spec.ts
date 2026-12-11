import { describe, expect, it } from 'vitest'
import { buildFlow, type ExpenseBlock, expenseBlock } from './flow'

const parts = (entries: Record<string, number>) =>
  new Map(Object.entries(entries))

const expenses = (
  blocks: Partial<Record<ExpenseBlock, Record<string, number>>>,
) =>
  new Map(
    Object.entries(blocks).map(([key, value]) => [
      key as ExpenseBlock,
      parts(value),
    ]),
  )

const total = (items: { amountCents: number }[]) =>
  items.reduce((sum, item) => sum + item.amountCents, 0)

describe('expenseBlock', () => {
  const plain = { isSubscription: false, isFixed: false }

  it("follows the recurring item's section first", () => {
    const category = { isSubscription: false, isFixed: true }
    expect(
      expenseBlock({ isSubscription: true, isFixedCost: true }, category),
    ).toBe('subscriptions')
    expect(
      expenseBlock({ isSubscription: false, isFixedCost: true }, plain),
    ).toBe('fixed')
    expect(
      expenseBlock({ isSubscription: false, isFixedCost: false }, category),
    ).toBe('everyday')
  })

  it('falls back on the category without an item', () => {
    expect(
      expenseBlock(undefined, { isSubscription: true, isFixed: true }),
    ).toBe('subscriptions')
    expect(
      expenseBlock(undefined, { isSubscription: false, isFixed: true }),
    ).toBe('fixed')
    expect(expenseBlock(undefined, plain)).toBe('everyday')
  })
})

describe('buildFlow', () => {
  it('merges income and leaves the rest', () => {
    const flow = buildFlow({
      incomeCents: 240_000,
      expenses: expenses({
        fixed: { rent: 65_000, energy: 9_000 },
        subscriptions: { subs: 9_500 },
        everyday: { food: 32_000 },
      }),
      movedToSavingsCents: 30_000,
      movedToInvestmentsCents: 15_000,
    })
    expect(flow.sources).toEqual([{ key: 'income', amountCents: 240_000 }])
    expect(flow.blocks.map((b) => [b.key, b.amountCents])).toEqual([
      ['fixed', 74_000],
      ['subscriptions', 9_500],
      ['saved', 45_000],
      ['everyday', 32_000],
      ['left', 79_500],
    ])
    expect(flow.blocks[0].parts.map((p) => p.key)).toEqual(['rent', 'energy'])
    expect(total(flow.sources)).toBe(total(flow.blocks))
  })

  it('shows money taken back from savings as a source', () => {
    const flow = buildFlow({
      incomeCents: 240_000,
      expenses: expenses({ everyday: { garage: 280_000 } }),
      movedToSavingsCents: -40_000,
      movedToInvestmentsCents: 0,
    })
    expect(flow.sources).toEqual([
      { key: 'income', amountCents: 240_000 },
      { key: 'reserves', amountCents: 40_000 },
    ])
    expect(flow.blocks.map((b) => b.key)).toEqual(['everyday'])
  })

  it('counts savings and investments apart: one taken back, one set aside', () => {
    const flow = buildFlow({
      incomeCents: 100_000,
      expenses: new Map(),
      movedToSavingsCents: -20_000,
      movedToInvestmentsCents: 10_000,
    })
    expect(flow.sources.find((s) => s.key === 'reserves')?.amountCents).toBe(
      20_000,
    )
    expect(flow.blocks.find((b) => b.key === 'saved')?.parts).toEqual([
      { key: 'investments', amountCents: 10_000 },
    ])
    expect(total(flow.sources)).toBe(total(flow.blocks))
  })

  it('takes from the account what income does not cover', () => {
    const flow = buildFlow({
      incomeCents: 0,
      expenses: expenses({ everyday: { food: 5_000 } }),
      movedToSavingsCents: 0,
      movedToInvestmentsCents: 0,
    })
    expect(flow.sources).toEqual([{ key: 'balance', amountCents: 5_000 }])
    expect(flow.blocks.map((b) => b.key)).toEqual(['everyday'])
  })

  it('leaves out a category its refunds outweigh', () => {
    const flow = buildFlow({
      incomeCents: 10_000,
      expenses: expenses({ everyday: { food: 3_000, shop: -2_000 } }),
      movedToSavingsCents: 0,
      movedToInvestmentsCents: 0,
    })
    expect(flow.blocks[0].parts).toEqual([{ key: 'food', amountCents: 3_000 }])
  })

  it('is empty for a month without money', () => {
    expect(
      buildFlow({
        incomeCents: 0,
        expenses: new Map(),
        movedToSavingsCents: 0,
        movedToInvestmentsCents: 0,
      }),
    ).toEqual({ sources: [], blocks: [] })
  })
})
