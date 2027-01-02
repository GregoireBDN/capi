import { describe, expect, it } from 'vitest'
import { pricedByHand, pricesSaved, pricesWalk } from './title-prices'

const WORLD = { isin: 'ZZ00MSCIWD03', priceSource: 'manual' }
const EMERGING = { isin: 'ZZ00EMMKT008', priceSource: 'provider' }
const EUROPE = { isin: 'ZZ00EURST600', priceSource: 'statement' }
const NEW = { isin: 'ZZ00NEWETF01', priceSource: null }

describe('the prices typed by hand, all in one panel (#1990)', () => {
  it('asks only for those that do not come by themselves', () => {
    expect(pricedByHand([WORLD, EMERGING, EUROPE, NEW])).toEqual([
      WORLD,
      EUROPE,
      NEW,
    ])
    expect(pricedByHand([EMERGING])).toEqual([])
  })

  it('saves the prices typed, as exact text, and leaves the others', () => {
    const lines = [WORLD, EUROPE, NEW]
    const typed = { [NEW.isin]: '12,3456', [WORLD.isin]: ' 1 495,20 ' }
    expect(pricesWalk(lines, typed, 1)).toMatchObject({
      prices: [
        { isin: WORLD.isin, priceEur: '1495.2' },
        { isin: NEW.isin, priceEur: '12.3456' },
      ],
      ready: true,
      // Every other one is typed: the key saves from the middle.
      saves: true,
    })
  })

  it('goes to the next one until the last, and refuses what is no price', () => {
    const lines = [WORLD, EUROPE, NEW]
    expect(pricesWalk(lines, {}, 0)).toMatchObject({
      prices: [],
      ready: false,
      saves: false,
    })
    const walk = pricesWalk(lines, { [WORLD.isin]: '1,2,3', x: '5' }, 2)
    expect(walk).toMatchObject({ prices: [], ready: false, saves: true })
    expect([...walk.wrong]).toEqual([WORLD.isin])
    expect([...walk.done]).toEqual([WORLD.isin])
  })

  it('says how many were saved', () => {
    expect(pricesSaved(1)).toBe('1 prix à jour')
    expect(pricesSaved(3)).toBe('3 prix à jour')
  })
})
