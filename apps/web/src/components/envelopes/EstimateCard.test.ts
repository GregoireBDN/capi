import { describe, expect, it } from 'vitest'
import {
  draftOf,
  lineColor,
  LINE_COLORS,
  linesByAmount,
  marginCents,
} from './EstimateCard'

const line = (id: string, amountCents: number) => ({
  id,
  label: id,
  icon: null as string | null,
  amountCents,
  paidCents: 0,
  payments: [],
})
const estimateOf = (lines: ReturnType<typeof line>[]) => ({
  lines,
  marginBp: 500,
  marginCents: 300,
  totalCents: 6_300,
  paidCents: 0,
  paidOutsideCents: 0,
})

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
      draftOf(
        estimateOf([
          { ...line('x', 6_000), label: 'Train', icon: 'train-front' },
        ]),
      ),
    ).toEqual({
      lines: [
        { id: 'x', label: 'Train', icon: 'train-front', amountCents: 6_000 },
      ],
      marginBp: 500,
    })
  })

  it('shows the largest lines first, keeping their colour index', () => {
    const sorted = linesByAmount(
      estimateOf([line('a', 5_000), line('b', 30_000), line('c', 5_000)]),
    )
    expect(sorted.map((s) => [s.line.id, s.index])).toEqual([
      ['b', 1],
      ['a', 0],
      ['c', 2],
    ])
  })

  it('cycles the line colours', () => {
    expect(lineColor(LINE_COLORS.length)).toBe(LINE_COLORS[0])
  })
})
