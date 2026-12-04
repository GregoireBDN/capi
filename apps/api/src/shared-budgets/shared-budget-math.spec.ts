import { describe, expect, it } from 'vitest'
import { comparedThrough, lineFigures, lineStatus } from './shared-budget-math'

describe('shared budget math (#562)', () => {
  it('compares through the earliest partial month, ignoring empty ones', () => {
    expect(
      comparedThrough([{ status: 'complete', dataUntil: null }, null]),
    ).toBeNull()
    expect(
      comparedThrough([
        { status: 'partial', dataUntil: '2026-11-18' },
        { status: 'partial', dataUntil: '2026-11-09' },
      ]),
    ).toBe(9)
    expect(
      comparedThrough([
        { status: 'empty', dataUntil: null },
        { status: 'partial', dataUntil: '2026-11-20' },
      ]),
    ).toBe(20)
  })

  it('reads a line against its target, and ahead of pace in a partial month', () => {
    expect(lineStatus(10000, 10001, null, null)).toBe('over')
    expect(lineStatus(10000, 8000, null, null)).toBe('warning')
    expect(lineStatus(10000, 6000, 6000, 5000)).toBe('warning')
    expect(lineStatus(10000, 6000, 4000, 5000)).toBe('under')
  })

  it('sums each member’s part and the like-for-like part', () => {
    const [line] = lineFigures(
      [{ lineId: 'l', targetCents: 30000 }],
      [
        {
          member: 'me',
          lineId: 'l',
          bookedOn: '2026-11-02',
          amountCents: 5000,
        },
        {
          member: 'me',
          lineId: 'l',
          bookedOn: '2026-11-20',
          amountCents: 7000,
        },
        {
          member: 'partner',
          lineId: 'l',
          bookedOn: '2026-11-08',
          amountCents: 3000,
        },
        {
          member: 'partner',
          lineId: 'other',
          bookedOn: '2026-11-08',
          amountCents: 999,
        },
      ],
      10,
      30,
    )
    expect(line).toEqual({
      lineId: 'l',
      targetCents: 30000,
      meCents: 12000,
      partnerCents: 3000,
      spentCents: 15000,
      comparedCents: 8000,
      paceCents: 10000,
      status: 'under',
    })
  })
})
