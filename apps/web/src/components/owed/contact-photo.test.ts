import { describe, expect, it } from 'vitest'
import { cropOf } from './contact-photo'

/** The square cut out of a picked picture (#1227). */
describe('cropOf', () => {
  const landscape = { width: 1200, height: 800 }

  it('takes the largest centred square at first', () => {
    expect(cropOf(landscape, { zoom: 1, offsetX: 0, offsetY: 0 })).toEqual({
      x: 200,
      y: 0,
      size: 800,
    })
  })

  it('narrows the square when zoomed and moves it with the finger', () => {
    expect(cropOf(landscape, { zoom: 2, offsetX: -100, offsetY: 50 })).toEqual({
      x: 300,
      y: 250,
      size: 400,
    })
  })

  it('never leaves the picture', () => {
    expect(
      cropOf(landscape, { zoom: 2, offsetX: 5_000, offsetY: -5_000 }),
    ).toEqual({ x: 800, y: 0, size: 400 })
    expect(cropOf(landscape, { zoom: 0.5, offsetX: 0, offsetY: 0 })).toEqual({
      x: 200,
      y: 0,
      size: 800,
    })
  })
})
