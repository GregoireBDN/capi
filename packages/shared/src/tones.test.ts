import { describe, expect, it } from 'vitest'
import type { WorthSquare } from './net-worth'
import { ACCOUNT_TONES, squareShades } from './tones'

const square = (key: WorthSquare['key']): WorthSquare => ({
  key,
  label: key,
  cents: 1_000,
})

describe('squareShades', () => {
  it('goes darker for each square of a colour already shown', () => {
    const [pea, savings, life, checking, others] = squareShades(
      (
        [
          'brokerage',
          'savings',
          'life_insurance',
          'checking',
          'others',
        ] as const
      ).map(square),
    )
    expect(pea).toBe(1)
    expect(savings).toBe(1)
    expect(life).toBeLessThan(pea)
    expect(checking).toBe(life)
    expect(others).toBe(1)
  })

  it('never gives the same look to two types', () => {
    const types = Object.keys(ACCOUNT_TONES) as (keyof typeof ACCOUNT_TONES)[]
    const shades = squareShades(types.map(square))
    const looks = types.map(
      (type, at) => `${ACCOUNT_TONES[type]} ${shades[at]}`,
    )
    expect(new Set(looks).size).toBe(types.length)
  })
})
