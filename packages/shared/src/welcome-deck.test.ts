import { describe, expect, it } from 'vitest'
import { OFFERED_MODULES } from './modules'
import {
  deckCards,
  deckKept,
  deckLine,
  deckStart,
  deckTitle,
} from './welcome-deck'
import type { WelcomeSummary } from './welcome'

const summary: WelcomeSummary = {
  month: null,
  recurring: { count: 6, monthlyCents: 8_700 },
  savedCents: 23_000,
  suggested: ['envelopes', 'subscriptions'],
}

const off = () => false

describe('« On garde quoi ? », one card at a time', () => {
  it('says what is to come in Placements while it is closed', () => {
    const say = (isClosed: () => boolean) =>
      deckCards(undefined, false, isClosed).find(
        ({ id }) => id === 'investments',
      )?.say
    expect(say(() => true)).toBe('Ton assurance vie. Bientôt : PEA et crypto.')
    expect(say(() => false)).toMatch(/^PEA/)
  })

  it('asks each module the welcome offers, but the assistant', () => {
    const ids = deckCards(undefined, false).map((card) => card.id)
    expect([...ids].sort()).toEqual(
      OFFERED_MODULES.filter((id) => id !== 'assistant').sort(),
    )
  })

  it('asks first about what Capi found, and says so', () => {
    const cards = deckCards(summary, false)
    expect(cards.slice(0, 2).map((card) => card.id)).toEqual([
      'subscriptions',
      'envelopes',
    ])
    expect(cards[0]?.say).toBe('Capi en a trouvé 6 dans ton relevé.')
    expect(deckCards(undefined, false).map((card) => card.say)).not.toContain(
      'Capi en a trouvé 0 dans ton relevé.',
    )
  })

  it('keeps Placements without asking once one is there', () => {
    const on = (id: string) => id === 'investments'
    const cards = deckCards(undefined, true)
    expect(cards.map((card) => card.id)).not.toContain('investments')
    expect(deckKept(cards, {}, on)).toEqual(new Set(['investments']))
  })

  it('keeps an assistant linked before coming back to the cards', () => {
    const on = (id: string) => id === 'assistant'
    expect(deckKept(deckCards(summary, false), {}, on)).toEqual(
      new Set(['assistant']),
    )
  })

  it('keeps the cards said « Oui » only, whatever was on', () => {
    const cards = deckCards(summary, false)
    expect(
      deckKept(cards, { subscriptions: true, envelopes: false }, off),
    ).toEqual(new Set(['subscriptions']))
  })

  it('opens on the first card without an answer, the list once all have one', () => {
    const cards = deckCards(summary, false)
    expect(deckStart(cards, {})).toBe(0)
    expect(deckStart(cards, { subscriptions: false })).toBe(1)
    const all = Object.fromEntries(cards.map(({ id }) => [id, true]))
    expect(deckStart(cards, all)).toBe(cards.length)
  })

  it('says what is kept in a few words', () => {
    expect(deckTitle(0)).toBe('On fait simple')
    expect(deckTitle(1)).toBe('Tu gardes 1 chose')
    expect(deckTitle(5)).toBe('Tu gardes 5 choses')
    expect(deckLine(deckCards(summary, false)[0])).toBe('Voir tes abonnements')
  })
})
