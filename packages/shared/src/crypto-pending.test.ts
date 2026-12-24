import { describe, expect, it } from 'vitest'
import {
  answeredText,
  pendingChoices,
  pendingStatus,
  pendingStepTitle,
  question,
  savedText,
  whenText,
} from './crypto-pending'
import type { PendingItem } from './crypto-pending'

const NOW = new Date('2026-02-20T10:00:00Z')

const arrival = (overrides: Partial<PendingItem> = {}): PendingItem => ({
  movementId: 'm-1',
  type: 'arrival',
  symbol: 'BTC',
  quantity: '0.1',
  from: '2026-02-03T08:00:00Z',
  at: '2026-02-10T08:00:00Z',
  candidates: [],
  ...overrides,
})

const candidate = {
  movementId: 'm-2',
  accountName: 'Plateforme test',
  quantity: '0.1',
  at: '2026-02-02T08:00:00Z',
}

describe('« À préciser » (#373)', () => {
  it('asks one question per movement, and says when', () => {
    expect(question(arrival())).toBe('D’où viennent ces 0,1 BTC ?')
    expect(question(arrival({ type: 'departure' }))).toBe(
      'Où sont partis ces 0,1 BTC ?',
    )
    expect(whenText(arrival(), NOW)).toBe(
      'Arrivés entre le 3 févr. et le 10 févr.',
    )
    expect(
      whenText(
        arrival({ type: 'departure', from: '2026-02-10T08:00:00Z' }),
        NOW,
      ),
    ).toBe('Partis le 10 févr.')
  })

  it('offers the other side only when one could be it', () => {
    expect(pendingChoices(arrival()).map((choice) => choice.label)).toEqual([
      'Achetés ailleurs',
      'Reçus gratuitement',
    ])
    expect(
      pendingChoices(arrival({ candidates: [candidate] })).map(
        (choice) => choice.next,
      ),
    ).toEqual(['pick', 'cost', { answer: 'gift' }])
    expect(
      pendingChoices(arrival({ type: 'departure' })).map(
        (choice) => choice.next,
      ),
    ).toEqual([{ answer: 'disposed' }])
  })

  it('titles each page, and says what was answered', () => {
    expect(pendingStepTitle(arrival(), 'pick')).toBe('Depuis quel envoi ?')
    expect(pendingStepTitle(arrival({ type: 'departure' }), 'pick')).toBe(
      'Vers quel compte ?',
    )
    expect(pendingStepTitle(arrival(), 'cost')).toBe('Prix de revient')
    expect(savedText(arrival(), { answer: 'gift' })).toBe(
      'Reçus gratuitement : coût 0 €',
    )
    expect(
      answeredText({
        type: 'arrival',
        symbol: 'BTC',
        quantity: '0.1',
        answer: 'bought',
        costCents: 450_000,
        counterpartAccountName: null,
      }),
    ).toBe('0,1 BTC achetés 4\u202f500,00\u00a0€')
  })

  it('says how many wait', () => {
    expect(pendingStatus(0)).toBe('Tout est précisé.')
    expect(pendingStatus(2)).toMatch(/^2 mouvements dont/)
  })
})
