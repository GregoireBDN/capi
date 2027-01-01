import type { IntentId } from '../intents'

/** What the assistant prepares (#1675); the user saves it. */
export const DRAFT_KINDS = ['budget', 'envelope', 'top_up'] as const
export type DraftKind = (typeof DRAFT_KINDS)[number]

/** What it may have to ask for, one at a time. */
export const DRAFT_ASKS = [
  'category',
  'envelope',
  'name',
  'amount',
  'due',
] as const
export type DraftAsks = (typeof DRAFT_ASKS)[number]

/** An envelope's limits, a budget's too. */
export const DRAFT_NAME_MAX = 100
export const DRAFT_AMOUNT_MAX_CENTS = 1_000_000_000

/** As far as it was said. */
export interface Draft {
  readonly kind: DraftKind
  readonly asks: DraftAsks | null
  /** A new envelope's. */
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
  ...said,
})
