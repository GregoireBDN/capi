import { describe, expect, it } from 'vitest'
import {
  FLOW_HEIGHT,
  labelY,
  layoutDeep,
  layoutFlow,
  MIN_CARD,
} from './money-flow-layout'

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

describe('layoutDeep', () => {
  it('flows each target on to its own parts, in order', () => {
    const { partRibbons, parts } = layoutDeep(
      [{ key: 'income', amountCents: 400 }],
      [
        { key: 'fixed', amountCents: 300 },
        { key: 'everyday', amountCents: 100 },
      ],
      [
        { key: 'fixed:rent', amountCents: 200 },
        { key: 'fixed:energy', amountCents: 100 },
        { key: 'everyday:food', amountCents: 100 },
      ],
    )
    expect(partRibbons.map((r) => `${r.from}>${r.to}`)).toEqual([
      'fixed>fixed:rent',
      'fixed>fixed:energy',
      'everyday>everyday:food',
    ])
    expect(parts[0].h).toBeCloseTo((200 / 400) * FLOW_HEIGHT)
  })
})

describe('labelY', () => {
  it('keeps a source label away from the labels already drawn', () => {
    const y = labelY({ y: 0, h: 400 }, [100, 300], 400)
    expect(y).toBeGreaterThan(150)
    expect(y).toBeLessThan(250)
  })

  it('lets a thin source label move around its span', () => {
    const y = labelY({ y: 380, h: 4 }, [382], 500)
    expect(Math.abs(y - 382)).toBeGreaterThan(30)
  })
})
