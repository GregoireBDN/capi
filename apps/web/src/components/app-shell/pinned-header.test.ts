import { describe, expect, it } from 'vitest'
import { isFolded } from './pinned-header'

const phone = (scrolled: number, now: boolean) =>
  isFolded({ scrolled, now, computer: false, whole: 85 })
const computer = (scrolled: number, now: boolean) =>
  isFolded({ scrolled, now, computer: true, whole: 116 })

describe('isFolded', () => {
  it('on a phone, folds at once and opens only at the very top', () => {
    expect(phone(14, false)).toBe(false)
    expect(phone(15, false)).toBe(true)
    expect(phone(3, true)).toBe(true)
    expect(phone(2, true)).toBe(false)
  })

  it('on a computer, folds once the rows came up by half its height', () => {
    expect(computer(58, false)).toBe(false)
    expect(computer(59, false)).toBe(true)
  })

  it('on a computer, opens a little higher than it folds, so it never flickers', () => {
    expect(computer(50, true)).toBe(true)
    expect(computer(42, true)).toBe(false)
  })
})
