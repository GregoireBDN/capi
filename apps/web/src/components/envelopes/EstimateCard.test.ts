import { describe, expect, it } from 'vitest'
import { draftOf, lineColor, LINE_COLORS, marginCents } from './EstimateCard'

describe('envelope estimate (#940)', () => {
  it('rounds the margin to the cent like the database', () => {
    expect(
      marginCents({
        lines: [
          { label: 'Refuges', amountCents: 39_500 },
          { label: 'Voiture', amountCents: 21_505 },
        ],
        marginBp: 1_000,
      }),
    ).toBe(6_101)
    expect(marginCents({ lines: [], marginBp: 1_000 })).toBe(0)
    expect(
      marginCents({
        lines: [{ label: 'A', amountCents: 100 }],
        marginBp: null,
      }),
    ).toBe(0)
  })

  it('starts a draft from the server estimate, or empty', () => {
    expect(draftOf(null)).toEqual({ lines: [], marginBp: null })
    expect(
      draftOf({
        lines: [
          { id: 'x', label: 'Train', icon: 'train-front', amountCents: 6_000 },
        ],
        marginBp: 500,
        marginCents: 300,
        totalCents: 6_300,
      }),
    ).toEqual({
      lines: [{ label: 'Train', icon: 'train-front', amountCents: 6_000 }],
      marginBp: 500,
    })
  })

  it('cycles the line colours', () => {
    expect(lineColor(LINE_COLORS.length)).toBe(LINE_COLORS[0])
  })
})
