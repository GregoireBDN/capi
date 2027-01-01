import { describe, expect, it } from 'vitest'
import { seriesMerchantKey } from '#/common/labels/series-key'
import { matchExpected, MerchantFit, merchantFit } from './expected-match'

/**
 * The shapes seen on a real bank read beside the bank's own export (#1522),
 * with made-up names, references and amounts.
 */
const SHAPES = {
  debit: {
    export: 'PRLV SEPA OPERATEUR FICTIF SA VOTRE FORFAIT MOBILE: 06XXXXX000',
    read: 'PRLV SEPA OPERATEUR FICTIF SA 100000000000000000000000000001 VOTRE FORFAIT MOBILE: 06XXXXX000 (FACTURE: 1234567890)',
    cents: -1999,
  },
  card: {
    export: 'PAIEMENT CB 0211 20,00 EUR EDITEUR* FICTIF CARTE 0000',
    read: 'PAIEMENT CB 0212 D00 XX00 DUBL EDITEUR* FICTIF CARTE 0000',
    cents: -2000,
  },
  nobody: {
    export: 'PAIEMENT CB 0311 4,50 EUR VIDEO FICTIVEPR CARTE 0000',
    read: 'PAIEMENT CB 0312 4,50 EUR',
    cents: -450,
  },
} as const

const charge = (
  id: string,
  on: string,
  cents: number,
  exportLabel: string,
) => ({
  id,
  bookingDate: on,
  amountCents: cents,
  expected: {
    recurringItemId: `item-${id}`,
    on,
    merchantKey: seriesMerchantKey(exportLabel, cents)!,
    name: 'Fictif',
  },
})
const row = (bookingDate: string, cents: number, rawLabel: string) => ({
  bookingDate,
  amountCents: cents,
  rawLabel,
  merchantKey: seriesMerchantKey(rawLabel, cents),
})
const pairs = (
  rows: ReturnType<typeof row>[],
  charges: ReturnType<typeof charge>[],
) =>
  matchExpected(rows, charges, 5).pairs.map((pair) => [
    pair.row,
    charges[pair.manual].id,
  ])

describe('a bank read’s labels beside the export’s (#1522)', () => {
  it.each(Object.entries(SHAPES))(
    '%s: the two labels give other keys, and name the same subscription',
    (_, shape) => {
      const expected = charge('e1', '2026-12-14', shape.cents, shape.export)
      const read = row('2026-12-15', shape.cents, shape.read)
      expect(read.merchantKey).not.toBe(expected.expected.merchantKey)
      expect(pairs([read], [expected])).toEqual([[0, 'e1']])
    },
  )

  it('reads each shape as surely as it can', () => {
    const fit = (shape: (typeof SHAPES)[keyof typeof SHAPES]) =>
      merchantFit(
        charge('e1', '2026-12-14', shape.cents, shape.export).expected,
        row('2026-12-14', shape.cents, shape.read),
        true,
      )
    expect(fit(SHAPES.debit)).toBe(MerchantFit.FIRST_WORDS)
    expect(fit(SHAPES.card)).toBe(MerchantFit.SAME_WORDS)
    expect(fit(SHAPES.nobody)).toBe(MerchantFit.NOBODY)
  })

  it('a debit cut at its reference matches at a new price', () => {
    const { debit } = SHAPES
    expect(
      pairs(
        [row('2026-12-15', -2499, debit.read)],
        [charge('e1', '2026-12-14', debit.cents, debit.export)],
      ),
    ).toEqual([[0, 'e1']])
  })

  it.each([SHAPES.card, SHAPES.nobody])(
    'a card payment worded otherwise needs the very same amount',
    (shape) => {
      expect(
        pairs(
          [row('2026-12-15', shape.cents - 100, shape.read)],
          [charge('e1', '2026-12-14', shape.cents, shape.export)],
        ),
      ).toEqual([])
    },
  )

  it('only a card payment may name nobody', () => {
    expect(
      pairs(
        [row('2026-12-15', -450, 'RETRAIT DAB 1512')],
        [charge('e1', '2026-12-14', -450, SHAPES.nobody.export)],
      ),
    ).toEqual([])
  })

  it('two subscriptions of one creditor each take the row of their amount', () => {
    const { debit } = SHAPES
    const fibre = debit.export.replace('MOBILE', 'FIBRE')
    expect(
      pairs(
        [
          row('2026-12-15', -2999, debit.read.replace('MOBILE', 'FIBRE')),
          row('2026-12-15', debit.cents, debit.read),
        ],
        [
          charge('mobile', '2026-12-14', debit.cents, debit.export),
          charge('fibre', '2026-12-16', -2999, fibre),
        ],
      ).sort(),
    ).toEqual([
      [0, 'fibre'],
      [1, 'mobile'],
    ])
  })

  it('a row of the very key wins over one that is only alike', () => {
    const { debit } = SHAPES
    expect(
      pairs(
        [
          row('2026-12-14', debit.cents, debit.read),
          row('2026-12-17', debit.cents, debit.export),
        ],
        [charge('e1', '2026-12-14', debit.cents, debit.export)],
      ),
    ).toEqual([[1, 'e1']])
  })

  it('another merchant’s card payment of the same amount is left alone', () => {
    const { card } = SHAPES
    expect(
      pairs(
        [
          row(
            '2026-12-14',
            card.cents,
            'PAIEMENT CB 1312 VILLE AUTRE FICTIF CARTE 0000',
          ),
        ],
        [charge('e1', '2026-12-14', card.cents, card.export)],
      ),
    ).toEqual([])
  })
})
