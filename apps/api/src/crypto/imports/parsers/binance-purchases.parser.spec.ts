import { describe, expect, it } from 'vitest'
import {
  BINANCE_CARD_PURCHASES,
  BINANCE_RECURRING_PLANS,
  binanceCardCsv,
  binanceCsv,
  binanceRecurringCsv,
} from '../testing/crypto-fixtures'
import {
  parseCoinAmount,
  parseFiatAmount,
  parsePurchaseHistory,
} from './binance-purchases.parser'
import { parsePurchaseHistoryExport } from './detect'

describe('Binance purchase histories (#904)', () => {
  it('reads the card purchases, failed ones left out', () => {
    const history = parsePurchaseHistory(binanceCardCsv(BINANCE_CARD_PURCHASES))
    expect(history).toEqual({
      format: 'binance_card',
      issues: [],
      purchases: [
        {
          lineNumber: 2,
          occurredAt: '2025-05-01T09:00:00Z',
          asset: 'BTC',
          quantity: '0.001',
          spentCents: 5000,
          currency: 'EUR',
        },
        {
          lineNumber: 3,
          occurredAt: '2025-04-05T11:58:00Z',
          asset: 'USDT',
          quantity: '20.5',
          spentCents: 2500,
          currency: 'USD',
        },
        {
          lineNumber: 4,
          occurredAt: '2025-04-01T09:55:00Z',
          asset: 'BTC',
          quantity: '0.003',
          spentCents: 20000,
          currency: 'EUR',
        },
      ],
    })
  })

  it('reads the recurring plans, failed ones left out', () => {
    const history = parsePurchaseHistory(
      binanceRecurringCsv(BINANCE_RECURRING_PLANS),
    )
    expect(history).toEqual({
      format: 'binance_recurring',
      issues: [],
      plans: [
        {
          lineNumber: 2,
          startedAt: '2025-04-02T07:59:00Z',
          asset: 'ETH',
          perExecutionCents: 5000,
          paidCents: 10000,
          totalQuantity: '0.09',
          currency: 'EUR',
        },
      ],
    })
  })

  it('lists unreadable lines, never keeps them', () => {
    const history = parsePurchaseHistory(
      binanceCardCsv([
        ['2025-04-01 09:55:00', 'Card', '2O0 EUR', '0.003 BTC', 'Successful'],
        ['2025-04-01 09:55:00', 'Card', '200 EUR', 'BTC', 'Successful'],
        ['2025-13-01 09:55:00', 'Card', '200 EUR', '0.003 BTC', 'Successful'],
      ]),
    )
    expect(history?.issues.map((issue) => issue.message)).toEqual([
      'Montant illisible',
      'Quantité illisible',
      'Date illisible',
    ])
    expect(history).toMatchObject({ purchases: [] })
  })

  it('reads amounts exactly', () => {
    expect(parseFiatAmount('200.00 EUR')).toEqual({
      cents: 20000,
      currency: 'EUR',
    })
    expect(parseFiatAmount('25 EUR')).toEqual({ cents: 2500, currency: 'EUR' })
    expect(parseFiatAmount('0.31 USD')).toEqual({ cents: 31, currency: 'USD' })
    expect(parseFiatAmount('1.005 EUR')).toBeNull()
    expect(parseFiatAmount('-5 EUR')).toBeNull()
    expect(parseCoinAmount('0.00412345 BTC')).toEqual({
      quantity: 4123450000000000n,
      asset: 'BTC',
    })
    expect(parseCoinAmount('0.1')).toBeNull()
  })

  it('tells a purchase history from the Transactions export', () => {
    const buffer = (text: string) => Buffer.from(text, 'utf8')
    expect(
      parsePurchaseHistoryExport(buffer(binanceCardCsv(BINANCE_CARD_PURCHASES)))
        ?.format,
    ).toBe('binance_card')
    expect(
      parsePurchaseHistoryExport(
        buffer(binanceRecurringCsv(BINANCE_RECURRING_PLANS)),
      )?.format,
    ).toBe('binance_recurring')
    expect(parsePurchaseHistoryExport(buffer(binanceCsv([])))).toBeNull()
  })
})
