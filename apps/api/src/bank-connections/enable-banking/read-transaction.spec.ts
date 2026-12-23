import { describe, expect, it } from 'vitest'
import { transaction } from '../testing/enable-banking-fake'
import { readTransaction } from './read-transaction'

const euros = (amount: string) => ({
  transaction_amount: { currency: 'EUR', amount },
})
const cents = (changes: object) => {
  const reading = readTransaction(transaction(changes))
  return 'operation' in reading ? reading.operation.amountCents : reading
}

describe('readTransaction', () => {
  it('reads a booked payment', () => {
    expect(readTransaction(transaction())).toEqual({
      operation: {
        bookingDate: '2026-12-01',
        valueDate: '2026-12-02',
        amountCents: -1250,
        balanceAfterCents: null,
        label: 'PAIEMENT CB 0112 PARIS BOULANGERIE FICTIVE',
      },
    })
  })

  it('dates it like the bank’s export: the day it was made', () => {
    expect(
      readTransaction(transaction({ transaction_date: '2026-11-30' })),
    ).toMatchObject({ operation: { bookingDate: '2026-11-30' } })
  })

  it.each([
    ['0.1', -10],
    ['1234.56', -123456],
    ['7', -700],
    ['12.5000', -1250],
    ['0.00', 0],
    ['90071992547409.91', -9007199254740991],
  ])('reads %s euros to the cent', (amount, expected) => {
    expect(cents(euros(amount))).toBe(expected)
  })

  it.each(['12.505', '-3.00', '1,50', '1e3', '', '99999999999999999'])(
    'does not guess the amount « %s »',
    (amount) => {
      expect(cents(euros(amount))).toEqual({ unreadable: 'amount' })
    },
  )

  it.each([
    [{ status: 'PDNG' }, { pending: true }],
    [{ status: 'INFO' }, { unreadable: 'status' }],
    [{ status: null }, { unreadable: 'status' }],
    [{ booking_date: null }, { unreadable: 'date' }],
    [{ booking_date: '2026-02-30' }, { unreadable: 'date' }],
    [{ transaction_date: '2026-02-30' }, { unreadable: 'date' }],
    [{ credit_debit_indicator: null }, { unreadable: 'amount' }],
    [{ remittance_information: [' '] }, { unreadable: 'label' }],
  ])('leaves out %o', (changes, expected) => {
    expect(readTransaction(transaction(changes))).toEqual(expected)
  })

  it('takes the other party’s name when the bank gives no label', () => {
    const parties = {
      remittance_information: null,
      creditor: { name: 'CAFE FICTIF' },
      debtor: { name: 'TITULAIRE FICTIF' },
    }
    expect(readTransaction(transaction(parties))).toMatchObject({
      operation: { label: 'CAFE FICTIF' },
    })
    expect(
      readTransaction(
        transaction({ ...parties, credit_debit_indicator: 'CRDT' }),
      ),
    ).toMatchObject({ operation: { label: 'TITULAIRE FICTIF' } })
  })

  it('reads the balance after, in both documented shapes', () => {
    const balance = { currency: 'EUR', amount: '-20.05' }
    for (const shape of [balance, { balance_amount: balance }]) {
      expect(
        readTransaction(transaction({ balance_after_transaction: shape })),
      ).toMatchObject({ operation: { balanceAfterCents: -2005 } })
    }
  })
})
