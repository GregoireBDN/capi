import { describe, expect, it } from 'vitest'
import {
  captureKinds,
  cardAccounts,
  doubtWords,
  foreignAmount,
  isMoneyIn,
  splitCaptures,
} from './captures'

/** Synthetic data only. */
interface Line {
  amountCents: number
  capturedAmount: string | null
  capturedCurrency: string | null
}
const line = (over: Partial<Line> = {}): Line => ({
  amountCents: -1_240,
  capturedAmount: null,
  capturedCurrency: null,
  ...over,
})

describe('captureKinds', () => {
  it('files money out as an expense, money back as an income or a refund', () => {
    expect(captureKinds(line())).toEqual(['expense'])
    expect(captureKinds(line({ amountCents: 800 }))).toEqual([
      'income',
      'expense',
    ])
  })

  it('reads a foreign capture by its typed sign', () => {
    const foreign = { amountCents: 0, capturedCurrency: 'USD' }
    expect(isMoneyIn(line({ ...foreign, capturedAmount: '-18.990' }))).toBe(
      false,
    )
    expect(isMoneyIn(line({ ...foreign, capturedAmount: '5.00' }))).toBe(true)
  })
})

describe('foreignAmount', () => {
  it('writes a foreign capture as typed, never through a float', () => {
    expect(
      foreignAmount(
        line({ capturedAmount: '-1234.500', capturedCurrency: 'USD' }),
      ),
    ).toBe('\u22121\u202f234,50\u00a0USD')
    expect(
      foreignAmount(line({ capturedAmount: '7', capturedCurrency: 'GBP' })),
    ).toBe('+7,00\u00a0GBP')
    expect(foreignAmount(line())).toBeNull()
  })

  it('groups a long amount in threes without a BigInt (the phone has none in Intl)', () => {
    expect(
      foreignAmount(
        line({
          capturedAmount: '12345678901234567890.1',
          capturedCurrency: 'JPY',
        }),
      ),
    ).toBe(
      '+12\u202f345\u202f678\u202f901\u202f234\u202f567\u202f890,10\u00a0JPY',
    )
    expect(
      foreignAmount(line({ capturedAmount: '-0.5', capturedCurrency: 'USD' })),
    ).toBe('\u22120,50\u00a0USD')
  })
})

describe('cardAccounts', () => {
  it('keeps the open accounts a card draws on', () => {
    const account = (type: string, archivedAt: string | null = null) => ({
      type,
      archivedAt,
    })
    expect(
      cardAccounts([
        account('checking'),
        account('savings'),
        account('meal_voucher'),
        account('gift_card', '2026-01-01T00:00:00Z'),
        account('crypto'),
      ]).map(({ type }) => type),
    ).toEqual(['checking', 'meal_voucher'])
  })
})

describe('a payment maybe declined (#1865)', () => {
  const again = { id: 'a', day: '2026-10-04', doubt: 'paid_again' } as const
  const absent = { id: 'b', day: '2025-10-04', doubt: 'not_at_bank' } as const

  it('asks about those first, the rest is to file', () => {
    const plain = { id: 'c', day: '2026-10-05', doubt: null }
    expect(splitCaptures([plain, again, absent])).toEqual({
      doubted: [again, absent],
      toFile: [plain],
    })
  })

  it('says why in a few words', () => {
    expect(doubtWords(again, '2026')).toBe('4 oct. · Repayé juste après')
    expect(doubtWords(absent, '2026')).toBe('4 oct. 2025 · Absent du relevé')
  })
})
