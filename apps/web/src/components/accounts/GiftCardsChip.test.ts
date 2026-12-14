import { describe, expect, it } from 'vitest'
import type { AccountDto } from '#/api/types.gen'
import { leftShare } from './GiftCardAccount'
import { openGiftCards } from './GiftCardsChip'

const card = (overrides: Partial<AccountDto>): AccountDto =>
  ({
    id: 'c',
    name: 'Carte',
    type: 'gift_card',
    archivedAt: null,
    balanceCents: 12_000,
    creditCents: 20_000,
    expiresOn: null,
    ...overrides,
  }) as AccountDto

describe('gift cards (#941)', () => {
  it('shows what is left as a share of what was put on it', () => {
    expect(leftShare(card({}))).toBe(60)
    expect(leftShare(card({ creditCents: null }))).toBe(0)
    expect(leftShare(card({ balanceCents: 30_000 }))).toBe(100)
  })

  it('lists the open cards, the one ending first on top', () => {
    const cards = openGiftCards([
      card({ id: 'late', expiresOn: '2027-06-01' }),
      card({ id: 'none' }),
      card({ id: 'closed', archivedAt: '2026-12-01T00:00:00Z' }),
      card({ id: 'soon', expiresOn: '2027-01-15' }),
      card({ id: 'bank', type: 'checking' }),
    ])
    expect(cards.map((c) => c.id)).toEqual(['soon', 'late', 'none'])
  })
})
