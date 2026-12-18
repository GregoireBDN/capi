import { describe, expect, it } from 'vitest'
import type { CaptureInboxLineDto, CategoryDto } from '#/api/types.gen'
import {
  captureKind,
  discCategories,
  DISCS_MAX,
  foreignAmount,
} from './capture-view'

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
  ...over,
})

const category = (
  id: string,
  kind: CategoryDto['kind'] = 'expense',
  archivedAt: string | null = null,
): CategoryDto => ({
  id,
  slug: id,
  name: id,
  kind,
  color: null,
  icon: null,
  archivedAt,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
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

describe('discCategories', () => {
  const all = [
    category('groceries'),
    category('restaurants'),
    category('transport'),
    category('leisure'),
    category('health'),
    category('old', 'expense', '2026-01-02T00:00:00Z'),
    category('salary', 'income'),
  ]

  it('puts the rule’s category first, then the most used of the kind', () => {
    const ids = discCategories(
      line({ categoryId: 'transport' }),
      ['restaurants', 'transport', 'old', 'salary', 'groceries', 'leisure'],
      all,
    ).map((item) => item.id)
    expect(ids).toEqual(['transport', 'restaurants', 'groceries', 'leisure'])
    expect(ids).toHaveLength(DISCS_MAX)
  })

  it('offers income categories for money back', () => {
    expect(
      discCategories(line({ amountCents: 500 }), ['groceries', 'salary'], all),
    ).toEqual([all[6]])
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
