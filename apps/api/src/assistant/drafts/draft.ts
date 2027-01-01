import type { IntentId } from '../intents'

/** What the assistant prepares (#1675, #1929, #1936); the user saves it. */
export const DRAFT_KINDS = [
  'budget',
  'envelope',
  'top_up',
  'operation',
  'share',
  'repayment',
  'cancellation',
  'filing',
  'trip',
  'value',
  'debt',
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
  'subscription',
  'account',
  'car',
  'km',
  'habit',
] as const
export type DraftAsks = (typeof DRAFT_ASKS)[number]

/** An envelope's limits, a budget's too. */
export const DRAFT_NAME_MAX = 100
export const DRAFT_AMOUNT_MAX_CENTS = 1_000_000_000
/** The whole of an expense, in basis points. */
export const WHOLE_BPS = 10_000
/** Of one trip, as its page. */
export const DRAFT_KM_MAX = 5_000
/** As many people as one sentence names. */
export const DRAFT_PEOPLE_MAX = 8

/** What an operation, its sharing or a repayment adds (#1929). */
export interface MoneyDraft {
  /** The day it was paid, never one to come. */
  readonly date: string | null
  /** Received, or repaid to the user; null while nothing says it. */
  readonly isMoneyIn: boolean | null
  /** Said to be shared, with whom or not yet. */
  readonly isShared: boolean
  readonly personId: string | null
  /** « Avec Léa et Hugo »: the ones after the first (#1936). */
  readonly otherIds: string[]
  /** Someone Capi does not know yet. */
  readonly personName: string | null
  /**
   * Their part: an amount, or a fraction; neither is the usual one. Of what
   * someone paid for the user, the user's own part.
   */
  readonly partCents: number | null
  readonly partBps: number | null
  /** « 10 € chacun »: of each of them, not of all together. */
  readonly isEach: boolean
  /** The expense that is shared, or the operation that is filed. */
  readonly transactionId: string | null
  /** « Tout »: all that is owed. */
  readonly isAll: boolean
  /** Repaid by a transfer, or otherwise; null while it is not known. */
  readonly byTransfer: boolean | null
}

/** What a subscription or a trip adds (#1936). */
export interface PageDraft {
  /** The subscription that stops. */
  readonly itemId: string | null
  readonly carId: string | null
  readonly km: number | null
  /** « Au km »: one more of a usual trip. */
  readonly habitId: string | null
}

/** As far as it was said. */
export interface Draft extends MoneyDraft, PageDraft {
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
  /** An envelope's day, or the first one without the subscription. */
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
  cancellation: 'cancel_subscription',
  filing: 'categorize',
  trip: 'fuel_trip',
  value: 'update_value',
  debt: 'share',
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
  otherIds: [],
  personName: null,
  partCents: null,
  partBps: null,
  isEach: false,
  transactionId: null,
  isAll: false,
  byTransfer: null,
  itemId: null,
  carId: null,
  km: null,
  habitId: null,
  ...said,
})
