import { describe, expect, it } from 'vitest'
import { todoLine } from './todos'

const TODAY = '2026-11-21'

describe('todoLine (#949)', () => {
  it('counts what waits in a badge', () => {
    expect(todoLine({ kind: 'review', count: 7 }, TODAY)).toEqual({
      key: 'review',
      tone: 'primary',
      title: 'Opérations à revoir',
      count: 7,
    })
  })

  it('says how far the bank data goes, nothing when there is none', () => {
    expect(
      todoLine({ kind: 'import', dataUntil: '2026-11-11', ageDays: 10 }, TODAY)
        .aside,
    ).toBe('11 nov.')
    expect(
      todoLine({ kind: 'import', dataUntil: null, ageDays: null }, TODAY).aside,
    ).toBeUndefined()
  })

  it('names the month to close and the month to budget', () => {
    expect(
      todoLine({ kind: 'close', month: '2026-10', missing: 1 }, TODAY).title,
    ).toBe('Clôturer octobre')
    expect(todoLine({ kind: 'budget', month: '2026-11' }, TODAY).title).toBe(
      'Budget de novembre',
    )
  })

  it('names the person of a single repayment, counts several', () => {
    const one = todoLine(
      {
        kind: 'repayment',
        count: 1,
        contactName: 'Camille',
        amountCents: 2_400,
      },
      TODAY,
    )
    expect(one.title).toBe('Remboursement de Camille')
    expect(one.aside?.replace(/\s/g, ' ')).toBe('24 €')
    expect(one.count).toBeUndefined()
    const several = todoLine(
      {
        kind: 'repayment',
        count: 3,
        contactName: 'Camille',
        amountCents: 2_400,
      },
      TODAY,
    )
    expect(several).toMatchObject({ title: 'Remboursements à lier', count: 3 })
    expect(several.aside).toBeUndefined()
  })

  it('says when a bank connection ends, or that it did', () => {
    const consent = {
      kind: 'bank_consent',
      id: 'b',
      name: 'Banque fictive',
      endsOn: '2026-11-26',
    } as const
    expect(todoLine({ ...consent, ended: false }, TODAY)).toMatchObject({
      key: 'bank-consent-b',
      title: 'Banque fictive',
      aside: 'Jusqu’au 26 nov.',
    })
    expect(todoLine({ ...consent, ended: true }, TODAY).aside).toBe(
      'À renouveler',
    )
  })
})
