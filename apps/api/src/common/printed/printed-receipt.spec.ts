import { describe, expect, it } from 'vitest'
import { findReceiptDay } from './printed-days'
import { receiptTotal } from './printed-receipt'

// Synthetic texts only.
describe('receiptTotal', () => {
  it.each([
    [['Total HT 10,00 €', 'TVA 2,00 €', 'Total TTC 12,00 €'], '12,00'],
    [['Total 12,00', 'Net à payer 9,50 €'], '9,50'],
    [['TOTAL', '1 428,00 €'], '1 428,00'],
  ])('reads %j', (lines, amount) => {
    expect(receiptTotal(lines)?.amount).toBe(amount)
  })

  it('never cuts a number it cannot read, nor guesses without a total', () => {
    expect(receiptTotal(['Total 1.234,56 €'])).toBeNull()
    expect(receiptTotal(['Café 2,10 €', 'Croissant 1,20 €'])).toBeNull()
  })
})

describe('findReceiptDay', () => {
  it.each([
    ['Facture du 14 octobre 2026', '2026-10-14'],
    ['Le 1er déc. 2026', '2026-12-01'],
    ['Émise le 14/10/2026, payable le 14 novembre 2026', '2026-10-14'],
    ['2 pièces 2026', null],
    ['31 février 2026', null],
  ])('reads « %s »', (text, day) => {
    expect(findReceiptDay(text, '2026-12-18')).toBe(day)
  })
})
