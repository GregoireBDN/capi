import { describe, expect, it } from 'vitest'
import {
  amountSlices,
  amountsOf,
  categoryPartDraft,
  categoryPartsBody,
  chargeBps,
  itemsSharedWith,
  percentSlices,
  percentText,
  roomForUsual,
  roomInCategory,
  sharedWith,
  shareSteps,
  slicesLabel,
  splitText,
  stepShare,
  takenCategories,
} from './usual-share'
import type { SharedCategory } from './usual-share'

const part = (contactId: string, bps: number, usual = false) => ({
  contactId,
  contactName: contactId,
  bps,
  usual,
  from: '2026-11-01',
})
const shared = (
  id: string,
  ...parts: ReturnType<typeof part>[]
): SharedCategory => ({
  category: { id },
  parts,
  ownBps: 10_000 - parts.reduce((sum, { bps }) => sum + bps, 0),
})

describe('the words of a share', () => {
  it('says a part and a split, the owner first', () => {
    expect(percentText(4_000)).toBe('40\u00a0%')
    expect(percentText(3_333)).toBe('33,33\u00a0%')
    expect(splitText(6_000, [{ bps: 4_000 }])).toBe('60-40')
    expect(splitText(5_000, [{ bps: 3_000 }, { bps: 2_000 }])).toBe('50-30-20')
  })

  it('reads a fixed amount as a whole percent of the charge', () => {
    expect(chargeBps({ bps: 5_000, amountCents: null }, 1_399)).toBe(5_000)
    expect(chargeBps({ bps: null, amountCents: 400 }, 1_300)).toBe(3_100)
    expect(chargeBps({ bps: null, amountCents: 2_000 }, 1_300)).toBe(10_000)
    expect(chargeBps({ bps: null, amountCents: 400 }, 0)).toBe(0)
  })

  it('draws the bar in percents, then in euros', () => {
    expect(
      slicesLabel(percentSlices(6_000, [{ name: 'Camille', bps: 4_000 }])),
    ).toBe('Toi 60\u00a0%, Camille 40\u00a0%')
    // They pay everything: no slice for the owner.
    expect(percentSlices(0, [{ name: 'Camille', bps: 10_000 }])).toHaveLength(1)
    const [mine, theirs] = amountSlices(6_400, [
      { name: 'Camille', amountCents: 2_560 },
    ])
    expect(mine).toMatchObject({ size: 3_840, mine: true })
    expect(theirs).toMatchObject({ size: 2_560, owe: true })
  })
})

describe('− and +', () => {
  it('moves by 5 % on round steps, from 5 % to what is left', () => {
    expect(stepShare(4_000, 1)).toBe(4_500)
    expect(stepShare(4_000, -1)).toBe(3_500)
    expect(stepShare(3_333, 1)).toBe(3_500)
    expect(stepShare(3_333, -1)).toBe(3_000)
    expect(stepShare(500, -1)).toBe(500)
    expect(stepShare(10_000, 1)).toBe(10_000)
    expect(stepShare(5_800, 1, 6_000)).toBe(6_000)
    const { less, more } = shareSteps(500, 'Camille')
    expect(less).toEqual({ label: 'Moins 5\u00a0% pour Camille', off: true })
    expect(more.off).toBe(false)
    expect(shareSteps(6_000, 'Camille', 6_000).more.off).toBe(true)
  })
})

describe('the shared categories', () => {
  const food = shared('food', part('a', 4_000, true), part('b', 2_000))
  const home = shared('home', part('b', 5_000))

  it('keeps those of a person and the room they have', () => {
    expect(sharedWith([food, home], 'a')).toEqual([food])
    expect(roomInCategory(food, 'a')).toBe(8_000)
    expect(roomInCategory(undefined, 'a')).toBe(10_000)
    expect(roomForUsual([food, home], 'a')).toBe(8_000)
    expect(roomForUsual([food, home], 'b')).toBe(10_000)
  })

  it('offers the others only, while there is room', () => {
    const full = shared('full', part('b', 10_000))
    expect(takenCategories([food, home, full], 'a')).toEqual([
      food.category.id,
      'full',
    ])
  })

  it('starts at what is stored, else at their usual part where it fits', () => {
    const a = { id: 'a', usualShareBps: 4_000 }
    const wide = { id: 'c', usualShareBps: 9_000 }
    expect(categoryPartDraft(food, a)).toMatchObject({
      set: true,
      max: 8_000,
      others: [{ name: 'b', bps: 2_000 }],
      since: 'la prochaine dépense',
    })
    expect(categoryPartDraft(food, wide)).toMatchObject({
      set: false,
      start: roomInCategory(food, 'c'),
      since: 'ce mois-ci',
    })
    expect(categoryPartDraft(undefined, a)).toMatchObject({
      set: false,
      start: 4_000,
      others: [],
    })
  })

  it('finds the subscriptions a person shares, never an ended one', () => {
    const item = (over = {}) => ({
      status: 'confirmed',
      ended: false,
      typicalAmountCents: 1_000,
      share: { contactId: 'a', bps: null, amountCents: 350 },
      ...over,
    })
    const found = itemsSharedWith(
      [
        item(),
        item({ ended: true }),
        item({ status: 'dismissed' }),
        item({ share: null }),
      ],
      'a',
    )
    expect(found.map(({ bps }) => bps)).toEqual([3_500])
    expect(itemsSharedWith([item()], 'b')).toEqual([])
  })

  it('sends everyone, a usual part as such', () => {
    const a = { id: 'a', usualShareBps: 4_000 }
    const b = { id: 'b', usualShareBps: 5_000 }
    expect(categoryPartsBody(food, b, 3_000)).toEqual([
      { contactId: 'a', bps: null },
      { contactId: 'b', bps: 3_000 },
    ])
    expect(categoryPartsBody(food, a, null)).toEqual([
      { contactId: 'b', bps: 2_000 },
    ])
    expect(categoryPartsBody(undefined, a, 4_000)).toEqual([
      { contactId: 'a', bps: null },
    ])
  })
})

describe('the parts of one expense', () => {
  it('adds up to their rates, as the API does', () => {
    expect(amountsOf(6_400, [{ bps: 4_000 }])).toEqual([2_560])
    expect(amountsOf(101, [{ bps: 5_000 }, { bps: 5_000 }])).toEqual([50, 51])
  })
})
