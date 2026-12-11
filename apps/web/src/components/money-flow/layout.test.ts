import { describe, expect, it } from 'vitest'
import { FLOW_HEIGHT, layoutFlow, MIN_CARD } from './layout'

describe('layoutFlow', () => {
  const sources = [
    { key: 'income', amountCents: 300 },
    { key: 'reserves', amountCents: 100 },
  ]
  const cards = [
    { key: 'fixed', amountCents: 150 },
    { key: 'subscriptions', amountCents: 2 },
    { key: 'everyday', amountCents: 248 },
  ]

  it('keeps every card at least a touch target high', () => {
    const { targets } = layoutFlow(sources, cards)
    expect(targets[1].boxH).toBe(MIN_CARD)
    expect(targets[0].h).toBeCloseTo((150 / 400) * FLOW_HEIGHT)
  })

  it('fills the cards top-down from the sources in order', () => {
    const { ribbons } = layoutFlow(sources, cards)
    expect(ribbons.map((r) => `${r.from}>${r.to}`)).toEqual([
      'income>fixed',
      'income>subscriptions',
      'income>everyday',
      'reserves>everyday',
    ])
    // The reserves' ribbon lands right under the income's in the same card.
    expect(ribbons[3].z0).toBeCloseTo(ribbons[2].z1)
    expect(ribbons[3].y1 - ribbons[3].y0).toBeCloseTo((100 / 400) * FLOW_HEIGHT)
  })
})
