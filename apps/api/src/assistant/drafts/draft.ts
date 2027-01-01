import type { IntentId } from '../intents'

/** What the assistant prepares (#1675, #1929); the user saves it. */
export const DRAFT_KINDS = [
  'budget',
  'envelope',
  'top_up',
  'operation',
  'share',
  'repayment',
] as const
export type DraftKind = (typeof DRAFT_KINDS)[number]

/** What it may have to ask for, one at a time. */
export const DRAFT_ASKS = [
  'category',
  'envelope',
  'name',
  'amount',
  'due',
  'day',
  'operation',
  'person',
  'way',
] as const
export type DraftAsks = (typeof DRAFT_ASKS)[number]

/** An envelope's limits, a budget's too. */
export const DRAFT_NAME_MAX = 100
export const DRAFT_AMOUNT_MAX_CENTS = 1_000_000_000
/** The whole of an expense, in basis points. */
export const WHOLE_BPS = 10_000

/** What an operation, its sharing or a repayment adds (#1929). */
export interface MoneyDraft {
  /** The day it was paid, never one to come. */
  readonly date: string | null
  /** Received, or repaid to the user; null while nothing says it. */
  readonly isMoneyIn: boolean | null
  /** Said to be shared, with whom or not yet. */
  readonly isShared: boolean
  readonly personId: string | null
  /** Someone Capi does not know yet. */
  readonly personName: string | null
  /** Their part: an amount, or a fraction; neither is the usual one. */
  readonly partCents: number | null
  readonly partBps: number | null
  /** The expense that is shared. */
  readonly transactionId: string | null
  /** « Tout »: all that is owed. */
  readonly isAll: boolean
  /** Repaid by a transfer, or otherwise; null while it is not known. */
  readonly byTransfer: boolean | null
}

/** As far as it was said. */
export interface Draft extends MoneyDraft {
  readonly kind: DraftKind
  readonly asks: DraftAsks | null
  /** A new envelope's, or what an operation is called. */
  readonly name: string | null
  readonly categoryId: string | null
  readonly envelopeId: string | null
  /** Where the money is taken from, when it was said. */
  readonly accountId: string | null
  readonly amountCents: number | null
  /** « 200 € par mois » for an envelope: its target waits for the day. */
  readonly isMonthly: boolean
  /** « Je ne sais pas »: an envelope without a target. */
  readonly noAmount: boolean
  readonly dueDate: string | null
  readonly noDueDate: boolean
  /** The month a budget starts, `YYYY-MM`; null for this one. */
  readonly from: string | null
}

/** The request each kind answers. */
export const DRAFT_INTENTS: Readonly<Record<DraftKind, IntentId>> = {
  budget: 'set_budget',
  envelope: 'create_envelope',
  top_up: 'add_to_envelope',
  operation: 'add_transaction',
  share: 'share',
  repayment: 'settle_up',
}

export const newDraft = (
  kind: DraftKind,
  said: Partial<Draft> = {},
): Draft => ({
  kind,
  asks: null,
  name: null,
  categoryId: null,
  envelopeId: null,
  accountId: null,
  amountCents: null,
  isMonthly: false,
  noAmount: false,
  dueDate: null,
  noDueDate: false,
  from: null,
  date: null,
  isMoneyIn: null,
  isShared: false,
  personId: null,
  personName: null,
  partCents: null,
  partBps: null,
  transactionId: null,
  isAll: false,
  byTransfer: null,
  ...said,
})
