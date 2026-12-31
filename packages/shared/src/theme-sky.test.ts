import { describe, expect, it } from 'vitest'
import {
  SKY_STOPS,
  skyAtX,
  skyFade,
  skyHeld,
  skyPlace,
  skyStop,
  skyThemeAt,
} from './theme-sky'

describe('the sky the theme is chosen in (#1858)', () => {
  it('leads each stop back to its own theme', () => {
    for (const { value, at } of SKY_STOPS) {
      expect(skyThemeAt(at)).toBe(value)
      expect(skyStop(value)).toBe(at)
      expect(skyAtX(skyPlace(at, 346).x, 346)).toBeCloseTo(at)
    }
  })

  it('takes the nearest theme when let go between two', () => {
    expect(skyThemeAt(0.2)).toBe('light')
    expect(skyThemeAt(0.3)).toBe('auto')
    expect(skyThemeAt(0.8)).toBe('dark')
    expect(skyThemeAt(1.3)).toBe('dark')
  })

  it('holds back a finger past the ends', () => {
    expect(skyHeld(0.4)).toBe(0.4)
    expect(skyHeld(-0.4)).toBeCloseTo(-0.1)
    expect(skyHeld(1.4)).toBeCloseTo(1.1)
  })

  it('has clouds by day and stars by night', () => {
    expect([skyFade('clouds', 0), skyFade('stars', 0)]).toEqual([1, 0])
    expect([skyFade('clouds', 1), skyFade('stars', 1)]).toEqual([0, 1])
  })
})
