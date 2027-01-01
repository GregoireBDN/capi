import { describe, expect, it } from 'vitest'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import {
  closeAmountTolerance,
  type ManualExpense,
  manualLookupRange,
  matchManualExpenses,
  missingExpected,
  presentExpected,
  reconcileManualExpenses,
  sameMerchant,
  unmatchedInPeriod,
} from './manual-match'

// Synthetic data only.
const manual = (
  id: string,
  bookingDate: string,
  amountCents: number,
  rawLabel = 'Sorties',
): ManualExpense => ({ id, bookingDate, amountCents, rawLabel })

const row = (bookingDate: string, amountCents: number, rawLabel = 'X') => ({
  bookingDate,
  amountCents,
  rawLabel,
})

describe('matchManualExpenses', () => {
  it('matches the same amount booked a few days later', () => {
    expect(
      matchManualExpenses(
        [row('2026-11-05', -1250, 'PAIEMENT CB CINEMA FAKE')],
        [manual('m1', '2026-11-03', -1250)],
      ),
    ).toEqual(['m1'])
  })

  it('needs the same amount', () => {
    expect(
      matchManualExpenses(
        [row('2026-11-03', -1251)],
        [manual('m1', '2026-11-03', -1250)],
      ),
    ).toEqual([null])
  })

  it('accepts up to the tolerance, either side, and no further', () => {
    const tol = MANUAL_MATCH_TOLERANCE_DAYS
    expect(tol).toBe(5)
    expect(
      matchManualExpenses(
        [row('2026-11-15', -500), row('2026-11-05', -700)],
        [
          manual('late', '2026-11-10', -500),
          manual('early', '2026-11-10', -700),
        ],
      ),
    ).toEqual(['late', 'early'])
    expect(
      matchManualExpenses(
        [row('2026-11-16', -500), row('2026-11-04', -700)],
        [
          manual('late', '2026-11-10', -500),
          manual('early', '2026-11-10', -700),
        ],
      ),
    ).toEqual([null, null])
  })

  it('honours a custom tolerance', () => {
    expect(
      matchManualExpenses(
        [row('2026-11-11', -500)],
        [manual('m1', '2026-11-10', -500)],
        0,
      ),
    ).toEqual([null])
    expect(() => matchManualExpenses([], [], -1)).toThrow(RangeError)
  })

  it('pairs identical amounts on the same day one to one', () => {
    const rows = [
      row('2026-11-08', -300, 'PAIEMENT CB BOULANGERIE FAKE'),
      row('2026-11-08', -300, 'PAIEMENT CB BOULANGERIE FAKE'),
      row('2026-11-08', -300, 'PAIEMENT CB BOULANGERIE FAKE'),
    ]
    const result = matchManualExpenses(rows, [
      manual('b', '2026-11-07', -300),
      manual('a', '2026-11-07', -300),
    ])
    // Two expenses noted, three identical bank rows: the extra one stays new.
    expect(result).toEqual(['a', 'b', null])
  })

  it('gives a bank row to the closest of several candidates', () => {
    const result = matchManualExpenses(
      [row('2026-11-10', -2000)],
      [manual('far', '2026-11-06', -2000), manual('near', '2026-11-09', -2000)],
    )
    expect(result).toEqual(['near'])
  })

  it('gives each of several candidates its closest row', () => {
    const result = matchManualExpenses(
      [row('2026-11-04', -2000), row('2026-11-12', -2000)],
      [manual('m10', '2026-11-10', -2000), manual('m03', '2026-11-03', -2000)],
    )
    expect(result).toEqual(['m03', 'm10'])
  })

  it('prefers a bank row booked after the expense at equal distance', () => {
    const result = matchManualExpenses(
      [row('2026-11-09', -800), row('2026-11-11', -800)],
      [manual('m1', '2026-11-10', -800)],
    )
    expect(result).toEqual([null, 'm1'])
  })

  it('ranks by label when dates tie', () => {
    const result = matchManualExpenses(
      [row('2026-11-10', -900, 'PAIEMENT CB LIBRAIRIE FAKE')],
      [
        manual('other', '2026-11-10', -900, 'Restaurant'),
        manual('book', '2026-11-10', -900, 'Librairie'),
      ],
    )
    expect(result).toEqual(['book'])
  })

  it('never matches rows left out', () => {
    expect(
      matchManualExpenses([null], [manual('m1', '2026-11-10', -900)]),
    ).toEqual([null])
  })

  it('does not depend on the order of the manual expenses', () => {
    const rows = [row('2026-11-08', -300), row('2026-11-09', -300)]
    const m = [
      manual('a', '2026-11-08', -300),
      manual('b', '2026-11-09', -300),
      manual('c', '2026-11-08', -300),
    ]
    expect(matchManualExpenses(rows, m)).toEqual(
      matchManualExpenses(rows, [...m].reverse()),
    )
  })
})

describe('unmatchedInPeriod', () => {
  it('flags the unmatched expenses whose bank row was due in the file', () => {
    const m = [
      manual('before', '2026-10-28', -100),
      manual('due', '2026-11-20', -100),
      manual('matched', '2026-11-20', -100),
      manual('edge', '2026-11-25', -100),
      manual('tooLate', '2026-11-26', -100),
    ]
    expect(
      unmatchedInPeriod(
        m,
        new Set(['matched']),
        '2026-11-01',
        '2026-11-30',
      ).map((x) => x.id),
    ).toEqual(['due', 'edge'])
  })
})

describe('manualLookupRange', () => {
  it('pads the period by the tolerance', () => {
    expect(manualLookupRange('2026-11-01', '2026-11-30')).toEqual({
      from: '2026-10-27',
      to: '2026-12-05',
    })
  })
})

describe('expected charges (#661)', () => {
  const expected = (
    id: string,
    on: string,
    amountCents: number,
    merchantKey = 'STREAMFAKE',
  ): ManualExpense => ({
    id,
    bookingDate: on,
    amountCents,
    rawLabel: 'Streamfake',
    expected: { recurringItemId: 'r1', on, merchantKey, name: 'Streamfake' },
  })
  const bank = (
    bookingDate: string,
    amountCents: number,
    merchantKey: string,
  ) => ({
    bookingDate,
    amountCents,
    rawLabel: 'PRLV SEPA STREAMFAKE',
    merchantKey,
  })

  it('matches by merchant, whatever the amount', () => {
    expect(
      matchManualExpenses(
        [bank('2026-12-06', -1349, 'STREAMFAKE')],
        [expected('e1', '2026-12-05', -1099)],
      ),
    ).toEqual(['e1'])
  })

  it('never matches another merchant, even at the same amount', () => {
    expect(
      matchManualExpenses(
        [bank('2026-12-05', -1099, 'OTHERFAKE')],
        [expected('e1', '2026-12-05', -1099)],
      ),
    ).toEqual([null])
  })

  it('added by hand (#914): also matches another merchant at the very same amount', () => {
    const byHand = (amountCents: number): ManualExpense => {
      const charge = expected('e1', '2026-12-14', amountCents, 'FAKEAI MAX')
      return { ...charge, expected: { ...charge.expected!, byAmount: true } }
    }
    expect(
      matchManualExpenses(
        [bank('2026-12-15', -6158, 'FAKEAI')],
        [byHand(-6158)],
      ),
    ).toEqual(['e1'])
    expect(
      matchManualExpenses(
        [bank('2026-12-15', -6100, 'FAKEAI')],
        [byHand(-6158)],
      ),
    ).toEqual([null])
  })

  it('stays within the window around its day', () => {
    expect(
      matchManualExpenses(
        [bank('2026-12-11', -1099, 'STREAMFAKE')],
        [expected('e1', '2026-12-05', -1099)],
      ),
    ).toEqual([null])
  })

  it('goes before the ordinary manual matching, one to one', () => {
    expect(
      matchManualExpenses(
        [
          bank('2026-12-05', -1099, 'STREAMFAKE'),
          bank('2026-12-05', -1099, 'OTHERFAKE'),
        ],
        [
          expected('e1', '2026-12-05', -1099),
          manual('m1', '2026-12-05', -1099),
        ],
      ),
    ).toEqual(['e1', 'm1'])
  })

  it('two rows as likely: neither replaces the charge, the merge is by hand', () => {
    const rows = [
      bank('2026-12-04', -1099, 'STREAMFAKE'),
      bank('2026-12-07', -1099, 'STREAMFAKE'),
    ]
    const charges = [expected('e1', '2026-12-05', -1099)]
    expect(matchManualExpenses(rows, charges)).toEqual([null, null])
    expect([...presentExpected(rows, charges)]).toEqual(['e1'])
    // Two charges for the two rows: each has its own, nothing to ask.
    const both = [...charges, expected('e2', '2026-12-07', -1099)]
    expect(matchManualExpenses(rows, both)).toEqual(['e1', 'e2'])
    // Only one at its amount: that one.
    const other = [rows[0], bank('2026-12-05', -4200, 'STREAMFAKE')]
    expect(matchManualExpenses(other, charges)).toEqual(['e1', null])
  })

  it('prefers the closest day, then the same amount', () => {
    expect(
      matchManualExpenses(
        [
          bank('2026-12-06', -1349, 'STREAMFAKE'),
          bank('2026-12-06', -1099, 'STREAMFAKE'),
        ],
        [expected('e1', '2026-12-05', -1099)],
      ),
    ).toEqual([null, 'e1'])
  })

  it('lists the charges a file covers without their row, apart from manual ones', () => {
    const list = [
      expected('e1', '2026-12-05', -1099),
      expected('e2', '2026-12-28', -1099),
      manual('m1', '2026-12-05', -500),
    ]
    expect(
      missingExpected(list, new Set(), '2026-12-01', '2026-12-31').map(
        (m) => m.id,
      ),
    ).toEqual(['e1'])
    expect(
      missingExpected(list, new Set(['e1']), '2026-12-01', '2026-12-31'),
    ).toEqual([])
    expect(
      unmatchedInPeriod(list, new Set(), '2026-12-01', '2026-12-31').map(
        (m) => m.id,
      ),
    ).toEqual(['m1'])
  })
})

describe('captured payments (#1019)', () => {
  const captured = (
    id: string,
    bookingDate: string,
    amountCents: number,
    merchant: string,
    foreignSign: -1 | 1 | null = null,
  ): ManualExpense => ({
    id,
    bookingDate,
    amountCents: foreignSign ? 0 : amountCents,
    rawLabel: merchant,
    capture: { merchantKey: merchant.toUpperCase(), foreignSign },
  })
  const bank = (
    bookingDate: string,
    amountCents: number,
    merchantKey: string,
  ) => ({
    bookingDate,
    amountCents,
    rawLabel: `PAIEMENT CB 0112 VILLE ${merchantKey} CARTE 0000`,
    merchantKey,
  })
  const reasons = (
    rows: Parameters<typeof reconcileManualExpenses>[0],
    list: ManualExpense[],
    options?: Parameters<typeof reconcileManualExpenses>[2],
  ) =>
    reconcileManualExpenses(rows, list, options).map((m) =>
      m ? `${m.id}:${m.reason}` : null,
    )

  it('matches the same amount as exact, whatever the merchant', () => {
    expect(
      reasons(
        [bank('2026-12-04', -1250, 'OTHERFAKE')],
        [captured('c1', '2026-12-02', -1250, 'Cafefake')],
      ),
    ).toEqual(['c1:exact'])
  })

  it('matches a close amount of the same merchant (a tip)', () => {
    expect(
      reasons(
        [bank('2026-12-04', -2300, 'CAFEFAKE')],
        [captured('c1', '2026-12-02', -2000, 'Cafefake')],
      ),
    ).toEqual(['c1:close'])
  })

  it('keeps the close amount within 3 € or 20 %', () => {
    expect(closeAmountTolerance(-1000)).toBe(300)
    expect(closeAmountTolerance(-6000)).toBe(1200)
    expect(
      reasons(
        [bank('2026-12-04', -1301, 'CAFEFAKE')],
        [captured('c1', '2026-12-02', -1000, 'Cafefake')],
      ),
    ).toEqual([null])
    expect(
      reasons(
        [bank('2026-12-04', -7200, 'FUELFAKE')],
        [captured('c1', '2026-12-02', -6000, 'Fuelfake')],
      ),
    ).toEqual(['c1:close'])
  })

  it('never matches a close amount of another merchant, or of the other sign', () => {
    expect(
      reasons(
        [bank('2026-12-04', -2300, 'OTHERFAKE')],
        [captured('c1', '2026-12-02', -2000, 'Cafefake')],
      ),
    ).toEqual([null])
    expect(
      reasons(
        [bank('2026-12-04', 100, 'CAFEFAKE')],
        [captured('c1', '2026-12-02', -100, 'Cafefake')],
      ),
    ).toEqual([null])
  })

  it('matches a foreign capture by merchant and day, the bank’s euros win', () => {
    expect(
      reasons(
        [bank('2026-12-05', -1712, 'SANDWICHFAKE')],
        [captured('c1', '2026-12-02', -1499, 'Sandwichfake', -1)],
      ),
    ).toEqual(['c1:foreign'])
    // Not money in for a payment, not another merchant, not after the window.
    expect(
      reasons(
        [
          bank('2026-12-05', 1712, 'SANDWICHFAKE'),
          bank('2026-12-05', -1712, 'OTHERFAKE'),
          bank('2026-12-08', -1712, 'SANDWICHFAKE'),
        ],
        [captured('c1', '2026-12-02', -1499, 'Sandwichfake', -1)],
      ),
    ).toEqual([null, null, null])
  })

  it('with two candidates, takes the closest day, then the closest amount', () => {
    const list = [captured('c1', '2026-12-02', -2000, 'Cafefake')]
    expect(
      reasons(
        [
          bank('2026-12-05', -2000, 'CAFEFAKE'),
          bank('2026-12-03', -2300, 'CAFEFAKE'),
        ],
        list,
      ),
    ).toEqual([null, 'c1:close'])
    expect(
      reasons(
        [
          bank('2026-12-03', -2300, 'CAFEFAKE'),
          bank('2026-12-03', -2100, 'CAFEFAKE'),
        ],
        list,
      ),
    ).toEqual([null, 'c1:close'])
  })

  it('leaves a declined payment unmatched, flagged with the period’s others', () => {
    const list = [captured('c1', '2026-12-02', -2000, 'Cafefake')]
    expect(reasons([bank('2026-12-03', -900, 'OTHERFAKE')], list)).toEqual([
      null,
    ])
    expect(
      unmatchedInPeriod(list, new Set(), '2026-12-01', '2026-12-31').map(
        (m) => m.id,
      ),
    ).toEqual(['c1'])
  })

  it('gives a typed manual entry no tolerance, even of the same merchant', () => {
    expect(
      reasons(
        [bank('2026-12-04', -2300, 'CAFEFAKE')],
        [manual('m1', '2026-12-02', -2000, 'Cafefake')],
      ),
    ).toEqual([null])
  })

  it('never matches a manual transaction the owner kept apart', () => {
    expect(
      reasons(
        [bank('2026-12-04', -2000, 'CAFEFAKE')],
        [
          captured('c1', '2026-12-02', -2000, 'Cafefake'),
          manual('m1', '2026-12-02', -2000),
        ],
        { excluded: new Set(['c1']) },
      ),
    ).toEqual(['m1:exact'])
  })

  it('names expected charges as such', () => {
    expect(
      reasons(
        [bank('2026-12-05', -1099, 'STREAMFAKE')],
        [
          {
            id: 'e1',
            bookingDate: '2026-12-05',
            amountCents: -1099,
            rawLabel: 'Streamfake',
            expected: {
              recurringItemId: 'r1',
              on: '2026-12-05',
              merchantKey: 'STREAMFAKE',
              name: 'Streamfake',
            },
          },
        ],
      ),
    ).toEqual(['e1:expected'])
  })
})

describe('sameMerchant', () => {
  it('compares keys, one being the other’s first words', () => {
    expect(sameMerchant('FUELFAKE', 'FUELFAKE')).toBe(true)
    expect(sameMerchant('FUELFAKE', 'FUELFAKE ACCESS')).toBe(true)
    expect(sameMerchant('FUELFAKE ACCESS', 'FUELFAKE')).toBe(true)
    expect(sameMerchant('FUEL', 'FUELFAKE')).toBe(false)
    expect(sameMerchant(null, 'FUELFAKE')).toBe(false)
    expect(sameMerchant(null, null)).toBe(false)
  })
})
