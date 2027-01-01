import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  numeric,
  type PgColumn,
  pgEnum,
  unique,
  varchar,
} from 'drizzle-orm/pg-core'
import { userText } from '#/database/schema/encrypted'

/**
 * How a payment was captured on the phone (#1017): the Apple Pay shortcut,
 * dictation (Siri), a screenshot or a photo read by the app, Claude, or an
 * expense noted in the app without a connection and sent later (#1293).
 */
export const CAPTURE_SOURCES = [
  'apple_pay',
  'dictation',
  'screenshot',
  'photo',
  'claude',
  'offline',
] as const
export type CaptureSource = (typeof CAPTURE_SOURCES)[number]

export const captureSourceEnum = pgEnum('capture_source', CAPTURE_SOURCES)

/**
 * Why a captured payment was maybe declined (#1865), Apple Pay telling the
 * phone of a payment the card refused too: paid again at once, or absent
 * from a statement that covers its day. `kept` is the owner's answer: the
 * question never comes back.
 */
export const DECLINED_DOUBTS = ['paid_again', 'not_at_bank', 'kept'] as const
export type DeclinedDoubt = (typeof DECLINED_DOUBTS)[number]
/** The doubts that wait for an answer. */
export const PENDING_DOUBTS = ['paid_again', 'not_at_bank'] as const
export type PendingDoubt = (typeof PENDING_DOUBTS)[number]

export const declinedDoubtEnum = pgEnum('declined_doubt', DECLINED_DOUBTS)

/**
 * Columns of a payment captured on the phone (#1017, « Paiements notés »): a
 * manual row the statement import absorbs like any other (`imports/reconcile/`).
 */
export function captureColumns() {
  return {
    /** How it was captured; null on every other row. */
    captureSource: captureSourceEnum('capture_source'),
    /** Waits in the « Paiements notés » inbox until the owner files it. */
    toConfirm: boolean('to_confirm').notNull().default(false),
    /**
     * The sender's key for this capture (a Shortcut may send twice) or for
     * this addition by hand (the answer may be lost, #1294): one row per key
     * and user.
     */
    captureKey: varchar('capture_key', { length: 100 }),
    /** Card or pass name the shortcut gave, under the user's key. */
    captureCard: userText('transactions', 'capture_card', { maxLength: 100 }),
    /**
     * A capture in another currency, kept as typed (exact decimal, ISO
     * code): its euro amount is unknown until the statement, so the row
     * holds 0 € and waits to be confirmed (#1019 matches it later).
     */
    capturedAmount: numeric('captured_amount', { precision: 14, scale: 3 }),
    capturedCurrency: varchar('captured_currency', { length: 3 }),
    /** Maybe declined (#1865), or kept by the owner; null without a doubt. */
    declinedDoubt: declinedDoubtEnum('declined_doubt'),
  }
}

interface CaptureRuleColumns {
  userId: PgColumn
  manual: PgColumn
  amountCents: PgColumn
  captureSource: PgColumn
  toConfirm: PgColumn
  captureKey: PgColumn
  capturedAmount: PgColumn
  capturedCurrency: PgColumn
  declinedDoubt: PgColumn
  bookingDate: PgColumn
}

/** Database rules of a captured payment (#1017). */
export function captureRules(t: CaptureRuleColumns) {
  return [
    // The « Paiements notés » inbox and its count.
    index('transactions_to_confirm_idx')
      .on(t.bookingDate)
      .where(sql`${t.toConfirm}`),
    // « Paiements notés » also asks about these, filed or not.
    index('transactions_declined_doubt_idx')
      .on(t.bookingDate)
      .where(sql`${t.declinedDoubt} in ('paid_again', 'not_at_bank')`),
    // A Shortcut that sends twice creates one line.
    unique('transactions_capture_key_unique').on(t.userId, t.captureKey),
    // Captured lines are entered by hand, never imported.
    check(
      'transactions_capture_only_manual',
      sql`${t.captureSource} is null or ${t.manual}`,
    ),
    // « Paiements notés » is a captured line's state only.
    check(
      'transactions_to_confirm_only_captured',
      sql`not ${t.toConfirm} or ${t.captureSource} is not null`,
    ),
    // Only a captured payment may have been declined.
    check(
      'transactions_declined_doubt_only_captured',
      sql`${t.declinedDoubt} is null or ${t.captureSource} is not null`,
    ),
    // A key is a line entered by hand's, made of safe characters.
    check(
      'transactions_capture_key_form',
      sql`${t.captureKey} is null or (${t.manual} and ${t.captureKey} ~ '^[A-Za-z0-9_.:-]{8,100}$')`,
    ),
    // A foreign capture: amount and currency together, not euros, on a
    // captured line.
    check(
      'transactions_captured_foreign_complete',
      sql`(${t.capturedAmount} is null) = (${t.capturedCurrency} is null)`,
    ),
    check(
      'transactions_captured_foreign_form',
      sql`${t.capturedCurrency} is null or (${t.captureSource} is not null and ${t.capturedCurrency} ~ '^[A-Z]{3}$' and ${t.capturedCurrency} <> 'EUR' and ${t.capturedAmount} <> 0)`,
    ),
  ]
}
