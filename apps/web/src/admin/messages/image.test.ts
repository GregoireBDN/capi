import { describe, expect, it } from 'vitest'
import { fitted } from './image'

describe('a picture for a message (#1850)', () => {
  it('fits its longest side, its shape kept', () => {
    expect(fitted({ width: 1179, height: 2556 })).toEqual({
      width: 554,
      height: 1200,
    })
  })

  it('is never made larger', () => {
    expect(fitted({ width: 300, height: 200 })).toEqual({
      width: 300,
      height: 200,
    })
  })
})
