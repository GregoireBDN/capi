import { describe, expect, it } from 'vitest'
import { surfaceOf } from './surface'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36'

describe('surfaceOf', () => {
  it.each([
    ['an iPhone', IPHONE, 5, 'iphone'],
    ['a Mac', MAC, 0, 'computer'],
    ['an iPad that says it is a Mac', MAC, 5, 'other'],
    ['a computer with a touch screen', WINDOWS, 10, 'computer'],
    ['an Android phone', ANDROID, 5, 'other'],
  ])('tells %s', (_name, userAgent, maxTouchPoints, surface) => {
    expect(surfaceOf({ userAgent, maxTouchPoints })).toBe(surface)
  })
})
