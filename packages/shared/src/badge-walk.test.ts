import { describe, expect, it } from 'vitest'
import { badgeSpot } from './badge-walk'

describe('badgeSpot', () => {
  it('puts the current badge in the middle, the others smaller beside it', () => {
    expect(badgeSpot(0)).toEqual({ shift: 0, scale: 1, seen: 'always' })
    expect(badgeSpot(1)).toEqual({ shift: 76, scale: 0.6, seen: 'always' })
    expect(badgeSpot(-1).shift).toBe(-76)
  })

  it('shows a second one where the screen has room, never a third', () => {
    expect(badgeSpot(-2)).toEqual({ shift: -134, scale: 0.6, seen: 'wide' })
    expect(badgeSpot(3).seen).toBe('never')
  })
})
