import { isCalendarDate } from '#/common/calendar'
import type { BankOperation, UnreadableReason } from '../bank-connector'
import type { EnableBankingTransaction } from './enable-banking.schemas'

const BOOKED = 'BOOK'
const PENDING = 'PDNG'

/** Read, not booked yet, or not readable without a guess. */
export type TransactionReading =
  | { operation: BankOperation }
  | { pending: true }
  | { unreadable: UnreadableReason }

/** An Enable Banking transaction as an operation; euros only. */
export function readTransaction(
  transaction: EnableBankingTransaction,
): TransactionReading {
  if (transaction.status === PENDING) return { pending: true }
  if (transaction.status !== BOOKED) return { unreadable: 'status' }

  const bookingDate = transaction.booking_date
  if (!bookingDate || !isCalendarDate(bookingDate)) {
    return { unreadable: 'date' }
  }
  const amountCents = signedCents(transaction)
  if (amountCents === null) return { unreadable: 'amount' }
  const label = labelOf(transaction)
  if (label === '') return { unreadable: 'label' }

  return {
    operation: {
      bookingDate,
      valueDate: dayOrNull(transaction.value_date),
      transactionDate: dayOrNull(transaction.transaction_date),
      amountCents,
      balanceAfterCents: balanceAfter(transaction),
      label,
    },
  }
}

function dayOrNull(day: string | null | undefined): string | null {
  return day && isCalendarDate(day) ? day : null
}

/** The amount comes without a sign: the indicator gives the direction. */
function signedCents(transaction: EnableBankingTransaction): number | null {
  const cents = euroCents(transaction.transaction_amount)
  if (cents === null || cents < 0) return null
  switch (transaction.credit_debit_indicator) {
    case 'CRDT':
      return cents
    case 'DBIT':
      return cents === 0 ? 0 : -cents
    default:
      return null
  }
}

function balanceAfter(transaction: EnableBankingTransaction): number | null {
  const balance = transaction.balance_after_transaction
  if (!balance) return null
  return euroCents(
    'balance_amount' in balance ? balance.balance_amount : balance,
  )
}

/** The bank's own words, else the other party's name. */
function labelOf(transaction: EnableBankingTransaction): string {
  const words = oneLine((transaction.remittance_information ?? []).join(' '))
  if (words !== '') return words
  const other =
    transaction.credit_debit_indicator === 'DBIT'
      ? transaction.creditor
      : transaction.debtor
  return oneLine(other?.name ?? '')
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** `"-12.5"` → `-1250`, from text to cents without a float; euros only. */
function euroCents(value: { currency: string; amount: string }): number | null {
  if (value.currency !== 'EUR') return null
  const match = /^(-?)(\d+)(?:\.(\d{1,2})0*)?$/.exec(value.amount)
  if (!match) return null
  const [, sign, units, decimals = ''] = match
  const cents = Number(units) * 100 + Number(decimals.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return sign && cents !== 0 ? -cents : cents
}
