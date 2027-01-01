import { describe, expect, it } from 'vitest'
import { accountTileTone } from './page-tile'

describe('accountTileTone', () => {
  it('gives a cash account the page tile’s own blue', () => {
    expect(accountTileTone('checking')).toBe('primary')
    expect(accountTileTone('savings')).toBe('primary')
  })

  it('keeps the colour of every other type', () => {
    expect(accountTileTone('brokerage')).toBe('chart7')
    expect(accountTileTone('meal_voucher')).toBe('chart2')
    expect(accountTileTone('gift_card')).toBe('chart5')
  })
})
