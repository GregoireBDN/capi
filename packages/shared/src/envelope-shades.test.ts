import { describe, expect, it } from 'vitest'
import { envelopeShade } from './envelope-shades'

describe('envelopeShade', () => {
  it('gives neighbours different blues, then starts again', () => {
    const shades = [0, 1, 2].map(envelopeShade)
    expect(new Set(shades).size).toBe(3)
    expect(envelopeShade(1).share).toBe(1)
    expect(envelopeShade(3)).toBe(shades[0])
  })
})
