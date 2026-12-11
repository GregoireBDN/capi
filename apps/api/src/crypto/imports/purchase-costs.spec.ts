import { describe, expect, it } from 'vitest'
import type {
  CardPurchase,
  RecurringPlan,
} from './parsers/binance-purchases.parser'
import {
  matchCardPurchases,
  matchRecurringPlans,
  NO_MATCH,
  NOT_EUR,
  OTHER_COST,
  type StoredPurchase,
} from './purchase-costs'

const line = (
  id: string,
  occurredAt: string,
  asset: string,
  quantity: string,
  eurCents: number | null = null,
  operation = 'Buy Crypto With Fiat',
): StoredPurchase => ({
  id,
  occurredAt,
  wallet: 'Spot',
  operation,
  asset,
  quantity,
  eurCents,
})

const card = (
  occurredAt: string,
  asset: string,
  quantity: string,
  spentCents: number,
  currency = 'EUR',
  lineNumber = 2,
): CardPurchase => ({
  lineNumber,
  occurredAt,
  asset,
  quantity,
  spentCents,
  currency,
})

describe('matchCardPurchases (#904)', () => {
  it('gives the purchase its cost: same coin, same quantity, minutes later', () => {
    const { fills, issues } = matchCardPurchases(
      [card('2025-06-14T08:10:00Z', 'BTC', '0.00512345', 20000)],
      [
        line('a', '2025-06-14T08:21:30Z', 'BTC', '0.00512345'),
        line('b', '2025-06-14T08:10:12Z', 'BTC', '0.00512346'),
        line(
          'c',
          '2025-06-14T08:10:05Z',
          'BTC',
          '0.00512345',
          null,
          'Transaction Buy',
        ),
      ],
    )
    expect(issues).toEqual([])
    expect(
      fills.map((fill) => [fill.movement.id, fill.eurCents, fill.already]),
    ).toEqual([['a', 20000, false]])
  })

  it('leaves a line out of the window, or already used, alone', () => {
    const { fills, issues } = matchCardPurchases(
      [
        card('2025-04-01T09:00:00Z', 'BTC', '0.003', 20000, 'EUR', 2),
        card('2025-04-01T09:01:00Z', 'BTC', '0.003', 20000, 'EUR', 3),
        card('2025-04-03T09:00:00Z', 'ETH', '0.1', 30000, 'EUR', 4),
      ],
      [
        line('a', '2025-04-01T09:05:00Z', 'BTC', '0.003'),
        line('b', '2025-04-03T16:00:00Z', 'ETH', '0.1'),
      ],
    )
    expect(fills.map((fill) => fill.movement.id)).toEqual(['a'])
    expect(issues).toEqual([
      { lineNumber: 3, message: NO_MATCH },
      { lineNumber: 4, message: NO_MATCH },
    ])
  })

  it('keeps an existing cost: same is a duplicate, another is listed', () => {
    const { fills, issues } = matchCardPurchases(
      [
        card('2025-04-01T09:00:00Z', 'BTC', '0.003', 20000, 'EUR', 2),
        card('2025-04-02T09:00:00Z', 'BTC', '0.004', 20000, 'EUR', 3),
      ],
      [
        line('a', '2025-04-01T09:01:00Z', 'BTC', '0.003', 20000),
        line('b', '2025-04-02T09:01:00Z', 'BTC', '0.004', 19000),
      ],
    )
    expect(fills.map((fill) => [fill.movement.id, fill.already])).toEqual([
      ['a', true],
    ])
    expect(issues).toEqual([{ lineNumber: 3, message: OTHER_COST }])
  })

  it('never converts another currency', () => {
    const { fills, issues } = matchCardPurchases(
      [card('2025-04-05T11:58:00Z', 'USDT', '20.5', 2500, 'USD')],
      [line('a', '2025-04-05T12:00:00Z', 'USDT', '20.50000000')],
    )
    expect(fills).toEqual([])
    expect(issues).toEqual([{ lineNumber: 2, message: NOT_EUR }])
  })
})

describe('matchRecurringPlans (#904)', () => {
  const plan = (overrides: Partial<RecurringPlan> = {}): RecurringPlan => ({
    lineNumber: 2,
    startedAt: '2024-03-02T10:00:00Z',
    asset: 'BTC',
    perExecutionCents: 2500,
    paidCents: 7500,
    totalQuantity: '0.006',
    currency: 'EUR',
    ...overrides,
  })

  it('prices each execution once the quantities add up', () => {
    const { fills, issues } = matchRecurringPlans(
      [plan()],
      [
        line('early', '2024-03-01T18:01:00Z', 'BTC', '0.0005'),
        line('a', '2024-03-02T10:05:00Z', 'BTC', '0.0021'),
        line('card', '2024-03-05T10:00:00Z', 'BTC', '0.0009', 3000),
        line('b', '2024-03-09T10:00:00Z', 'BTC', '0.0019'),
        line('c', '2024-03-16T10:00:00Z', 'BTC', '0.002'),
        line('d', '2024-03-23T10:00:00Z', 'BTC', '0.002'),
      ],
    )
    expect(issues).toEqual([])
    expect(fills.map((fill) => [fill.movement.id, fill.eurCents])).toEqual([
      ['a', 2500],
      ['b', 2500],
      ['c', 2500],
    ])
  })

  it('lists a plan whose executions do not add up', () => {
    const { fills, issues } = matchRecurringPlans(
      [plan({ totalQuantity: '0.0061' })],
      [
        line('a', '2024-03-02T10:05:00Z', 'BTC', '0.0021'),
        line('b', '2024-03-09T10:00:00Z', 'BTC', '0.0019'),
        line('c', '2024-03-16T10:00:00Z', 'BTC', '0.002'),
      ],
    )
    expect(fills).toEqual([])
    expect(issues).toEqual([{ lineNumber: 2, message: NO_MATCH }])
  })

  it('gives two plans of one coin their own executions, in order', () => {
    const { fills } = matchRecurringPlans(
      [
        plan({ lineNumber: 3, paidCents: 5000, totalQuantity: '0.004' }),
        plan({
          lineNumber: 2,
          startedAt: '2024-03-01T18:00:00Z',
          perExecutionCents: 1500,
          paidCents: 1500,
          totalQuantity: '0.0005',
        }),
      ],
      [
        line('single', '2024-03-01T18:01:00Z', 'BTC', '0.0005'),
        line('a', '2024-03-02T10:05:00Z', 'BTC', '0.0021'),
        line('b', '2024-03-09T10:00:00Z', 'BTC', '0.0019'),
      ],
    )
    expect(fills.map((fill) => [fill.movement.id, fill.eurCents])).toEqual([
      ['single', 1500],
      ['a', 2500],
      ['b', 2500],
    ])
  })
})
