import { describe, expect, it } from 'vitest'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { captureKind, foreignAmount } from './capture-view'

/** Synthetic data only. */
const line = (
  over: Partial<CaptureInboxLineDto> = {},
): CaptureInboxLineDto => ({
  id: 'l1',
  day: '2026-12-15',
  amountCents: -1_240,
  merchant: 'Boulangerie test',
  card: null,
  source: 'apple_pay',
  capturedAmount: null,
  capturedCurrency: null,
  categoryId: null,
  accountId: 'a1',
  newCard: false,
  ...over,
})

describe('captureKind', () => {
  it('reads money out as an expense and money back as income', () => {
    expect(captureKind(line())).toBe('expense')
    expect(captureKind(line({ amountCents: 800 }))).toBe('income')
  })

  it('reads a foreign capture by its typed sign', () => {
    const foreign = { amountCents: 0, capturedCurrency: 'USD' }
    expect(captureKind(line({ ...foreign, capturedAmount: '-18.990' }))).toBe(
      'expense',
    )
    expect(captureKind(line({ ...foreign, capturedAmount: '5.00' }))).toBe(
      'income',
    )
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
})
