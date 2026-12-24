import { describe, expect, it } from 'vitest'
import {
  movementAmount,
  movementCoins,
  movementEditable,
  movementLink,
  movementQuantity,
  movementsAbout,
  movementsSummary,
} from './investment-movements'
import type { Movement } from './investment-movements'

const exchange = { id: 'a-exchange', name: 'Plateforme test' }
const wallet = { id: 'a-wallet', name: 'Wallet test' }

const withdrawal = (overrides: Partial<Movement> = {}): Movement => ({
  source: 'crypto',
  date: '2026-02-03',
  from: exchange,
  to: null,
  amountCents: 45_000,
  asset: 'BTC',
  quantity: '0.011700000000000000',
  cryptoKind: 'withdrawal',
  linkable: true,
  ...overrides,
})

describe('a movement (#296)', () => {
  it('trims a quantity, exactly', () => {
    expect(movementQuantity('0.011700000000000000')).toBe('0,0117')
    expect(movementQuantity('2.000000000000000000')).toBe('2')
    expect(movementCoins(withdrawal())).toBe('0,0117 BTC')
  })

  it('says the euros moved, or the cost the coins left with', () => {
    expect(
      movementAmount(
        withdrawal({ source: 'bank', amountCents: 50_000, quantity: null }),
      ),
    ).toBe('500,00\u00a0€')
    expect(movementAmount(withdrawal())).toBe('coût 450,00\u00a0€')
    expect(movementAmount(withdrawal({ amountCents: null }))).toBe(
      'coût inconnu',
    )
    expect(
      movementAmount(withdrawal({ amountCents: null, cryptoKind: 'deposit' })),
    ).toBe('')
  })

  it('links the side that is not the exchange', () => {
    expect(movementLink(withdrawal()).direction).toBe('Vers')
    expect(
      movementLink(
        withdrawal({ cryptoKind: 'deposit', from: wallet, to: exchange }),
      ),
    ).toEqual({ exchange, linked: wallet, direction: 'Depuis' })
  })

  it('can be linked while it waits, changed only on its exchange', () => {
    expect(movementEditable(withdrawal(), wallet.id)).toBe(true)
    const linked = withdrawal({ to: wallet })
    expect(movementEditable(linked, wallet.id)).toBe(false)
    expect(movementEditable(linked, exchange.id)).toBe(true)
    expect(movementEditable(withdrawal({ linkable: false }))).toBe(false)
  })

  it('sums the list up in a few words', () => {
    const linked = withdrawal({ to: wallet })
    expect(movementsSummary([linked, linked], '2026')).toBe(
      '2 · le dernier le 3 févr.',
    )
    expect(movementsSummary([withdrawal(), linked], '2026')).toBe('1 à lier')
    expect(movementsAbout([withdrawal()])).toMatch(
      /Un mouvement est à lier à son compte\.$/,
    )
    expect(movementsAbout([linked])).toMatch(/le reçoit\.$/)
  })
})
