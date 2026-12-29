import { describe, expect, it } from 'vitest'
import {
  draftOf,
  estimateBody,
  lineColorIndex,
  LINE_COLOR_COUNT,
  lineErrors,
  linePaidRatio,
  linesByAmount,
  marginCents,
  paidBy,
  stepMargin,
  tickChanges,
  withLine,
  withoutLine,
} from './estimate'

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
    expect(lineColorIndex(LINE_COLOR_COUNT)).toBe(0)
    expect(lineColorIndex(LINE_COLOR_COUNT + 3)).toBe(3)
  })

  it('says how far a line is paid, never past full', () => {
    expect(linePaidRatio({ amountCents: 10_000, paidCents: 2_500 })).toBe(0.25)
    expect(linePaidRatio({ amountCents: 10_000, paidCents: 20_000 })).toBe(1)
    expect(linePaidRatio({ amountCents: 0, paidCents: 500 })).toBe(0)
  })

  it('refuses a line without a name or an amount', () => {
    expect(lineErrors('Train', 6_000)).toEqual({ label: null, amount: null })
    expect(lineErrors('  ', null)).toEqual({
      label: 'Indiquez un nom.',
      amount: 'Indiquez un montant.',
    })
    expect(lineErrors('Train', 0).amount).toBe('Indiquez un montant.')
  })

  it('changes, adds and removes a line', () => {
    const draft = {
      lines: [
        { id: 'a', label: 'A', amountCents: 100 },
        { id: 'b', label: 'B', amountCents: 200 },
      ],
      marginBp: 1_000,
    }
    const c = { label: 'C', amountCents: 300 }
    expect(withLine(draft, null, c).lines.map((l) => l.label)).toEqual([
      'A',
      'B',
      'C',
    ])
    expect(withLine(draft, 0, c).lines.map((l) => l.label)).toEqual(['C', 'B'])
    expect(withoutLine(draft, 0).lines.map((l) => l.label)).toEqual(['B'])
  })

  it('steps the margin by 5 % between none and 50 %', () => {
    expect(stepMargin(0, -1)).toBe(0)
    expect(stepMargin(0, 1)).toBe(500)
    expect(stepMargin(5_000, 1)).toBe(5_000)
  })

  it('sends no margin without a line', () => {
    expect(estimateBody({ lines: [], marginBp: 1_000 }).marginBp).toBeNull()
    expect(
      estimateBody({
        lines: [{ label: 'A', amountCents: 100 }],
        marginBp: 1_000,
      }).marginBp,
    ).toBe(1_000)
  })
})

describe('« Déjà payé » of a line (#1706)', () => {
  it('names its one expense, or says how many', () => {
    const paid = { label: 'Compagnie Démo', paidCents: 42_000 }
    expect(paidBy([])).toBeNull()
    expect(paidBy([paid])).toBe('Compagnie Démo')
    expect(paidBy([paid, paid])).toBe('2 dépenses')
  })

  it('sends only what the ticks changed', () => {
    expect(tickChanges(['a', 'b'], new Set(['b', 'c']))).toEqual({
      add: ['c'],
      remove: ['a'],
    })
    expect(tickChanges(['a'], new Set(['a']))).toEqual({ add: [], remove: [] })
  })
})
