import { BadRequestException, NotFoundException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import type { TradeDto } from './dto/positions.dto'
import { afterTrade, type Held } from './trades'

const held = (
  quantity: string,
  unitCostEur: string | null,
  cashCents = 0,
): Held => ({
  cashCents,
  lines: [
    { securityId: 'world', quantity, unitCostEur, priceEur: null },
    { securityId: 'other', quantity: '1', unitCostEur: '5', priceEur: null },
  ],
})
const trade = (
  side: TradeDto['side'],
  quantity: string,
  unitPriceEur: string,
): TradeDto => ({ side, quantity, unitPriceEur })

describe('shares bought and sold (#1956)', () => {
  it.each([
    ['the same price', '10', '100', '5', '100', '15', '100'],
    ['a higher price', '10', '100', '10', '200', '20', '150'],
    ['fractions', '1.5', '20', '0.25', '27', '1.75', '21'],
    ['an endless average', '1', '10', '2', '11', '3', '10.666666666667'],
    ['a tie, to the even one', '1', '0', '1', '0.000000000001', '2', '0'],
  ])(
    'averages what one costs: %s',
    (_what, quantity, cost, more, price, total, average) => {
      const { lines } = afterTrade(
        held(quantity, cost),
        'world',
        trade('buy', more, price),
      )
      expect(lines[0]).toMatchObject({ quantity: total, unitCostEur: average })
      expect(lines[1]).toMatchObject({ quantity: '1', unitCostEur: '5' })
    },
  )

  it('leaves an unknown cost unknown', () => {
    const { lines } = afterTrade(
      held('10', null),
      'world',
      trade('buy', '1', '50'),
    )
    expect(lines[0]).toMatchObject({ quantity: '11', unitCostEur: null })
  })

  it('sells some without touching what the others cost', () => {
    const { lines } = afterTrade(
      held('10.5', '100'),
      'world',
      trade('sell', '0.5', '120'),
    )
    expect(lines[0]).toMatchObject({ quantity: '10', unitCostEur: '100' })
  })

  it('takes the title off once all are sold, never more than held', () => {
    const all = afterTrade(held('3', '9'), 'world', trade('sell', '3', '10'))
    expect(all.lines.map((line) => line.securityId)).toEqual(['other'])
    expect(() =>
      afterTrade(held('3', '9'), 'world', trade('sell', '3.000001', '10')),
    ).toThrow(BadRequestException)
  })

  it('moves the money not invested, which never goes below zero', () => {
    const cashAfter = (cash: number, one: TradeDto) =>
      afterTrade(held('10', '10', cash), 'world', one).cashCents
    expect(cashAfter(50_000, trade('buy', '3', '100.005'))).toBe(19_998)
    expect(cashAfter(5_000, trade('buy', '3', '100'))).toBe(0)
    expect(cashAfter(5_000, trade('sell', '2', '100'))).toBe(25_000)
  })

  it('refuses an amount no account can hold', () => {
    const huge = trade('sell', '1', '99999999999999999999')
    expect(() => afterTrade(held('1', '1'), 'world', huge)).toThrow(
      BadRequestException,
    )
  })

  it('knows only what the account holds', () => {
    for (const id of ['gone', undefined]) {
      expect(() =>
        afterTrade(held('1', '1'), id, trade('sell', '1', '1')),
      ).toThrow(NotFoundException)
    }
  })
})
