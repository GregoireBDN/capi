import { z } from 'zod'

/**
 * What the adapter reads of Enable Banking's answers
 * (https://enablebanking.com/docs/api/reference/); the rest is ignored.
 */

const amount = z.object({ currency: z.string(), amount: z.string() })
const party = z.object({ name: z.string().nullish() }).nullish()

export const banksAnswer = z.object({
  aspsps: z.array(
    z.object({
      name: z.string(),
      country: z.string(),
      /** In seconds. */
      maximum_consent_validity: z.number().nullish(),
    }),
  ),
})

export const authAnswer = z.object({ url: z.url({ protocol: /^https$/ }) })

export const sessionAnswer = z.object({
  session_id: z.string().min(1),
  access: z.object({ valid_until: z.iso.datetime({ offset: true }) }),
  accounts: z.array(
    z.object({
      /** Missing when the bank lists the account but does not open it. */
      uid: z.string().nullish(),
      /** Matches one account between sessions, whoever authorised them. */
      identification_hash: z.string().min(1).nullish(),
      cash_account_type: z.string(),
      currency: z.string(),
    }),
  ),
})

const transaction = z.object({
  status: z.string().nullish(),
  credit_debit_indicator: z.string().nullish(),
  transaction_amount: amount,
  /** The day it was made: the « Date » of a CIC export (#1311). */
  transaction_date: z.string().nullish(),
  booking_date: z.string().nullish(),
  value_date: z.string().nullish(),
  /** The amount itself, or wrapped: both shapes are documented. */
  balance_after_transaction: z
    .union([amount, z.object({ balance_amount: amount })])
    .nullish(),
  remittance_information: z.array(z.string()).nullish(),
  creditor: party,
  debtor: party,
})
export type EnableBankingTransaction = z.infer<typeof transaction>

export const transactionsAnswer = z.object({
  transactions: z.array(transaction),
  continuation_key: z.string().nullish(),
})

export const errorAnswer = z.object({
  error: z.string().regex(/^[A-Z][A-Z_]{1,60}$/),
})
