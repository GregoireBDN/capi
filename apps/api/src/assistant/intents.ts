import type { ModuleId } from '@capi/shared/modules'

/**
 * What the assistant does with a request (#1667):
 * - `answer`: it answers alone, with the figures of the pages;
 * - `prepare`: it fills an entry, the user saves;
 * - `open`: it opens the right page, or explains the steps;
 * - `claude`: it hands the question over to the user's own Claude;
 * - `talk`: about the conversation itself, or not for Capi.
 */
export type IntentKind = 'answer' | 'prepare' | 'open' | 'claude' | 'talk'

interface Intent {
  readonly kind: IntentKind
  /** The module it belongs to: off, the assistant says so (ADR 0013). */
  readonly module?: ModuleId
}

/**
 * Every request the assistant knows. A new one needs its example phrases
 * (`phrases/`) and at least two exam phrases (`exam/`): the spec refuses it
 * otherwise.
 */
export const INTENTS = {
  spending: { kind: 'answer' },
  balances: { kind: 'answer' },
  net_worth: { kind: 'answer' },
  budget: { kind: 'answer' },
  forecast: { kind: 'answer', module: 'forecast' },
  subscriptions: { kind: 'answer', module: 'subscriptions' },
  owed: { kind: 'answer', module: 'shared-expenses' },
  search: { kind: 'answer' },
  income: { kind: 'answer' },
  refunds: { kind: 'answer' },
  savings: { kind: 'answer' },
  envelopes: { kind: 'answer', module: 'envelopes' },
  investments: { kind: 'answer', module: 'investments' },
  crypto: { kind: 'answer', module: 'crypto' },
  year: { kind: 'answer', module: 'year-review' },
  month: { kind: 'answer', module: 'month-close' },
  todo: { kind: 'answer' },
  imports: { kind: 'answer' },
  payslips: { kind: 'answer', module: 'salary' },
  documents: { kind: 'answer', module: 'documents' },
  trips: { kind: 'answer', module: 'fuel' },
  cars: { kind: 'answer', module: 'fuel' },
  overview: { kind: 'answer' },
  add_transaction: { kind: 'prepare' },
  add_to_envelope: { kind: 'prepare', module: 'envelopes' },
  create_envelope: { kind: 'prepare', module: 'envelopes' },
  share: { kind: 'prepare', module: 'shared-expenses' },
  settle_up: { kind: 'prepare', module: 'shared-expenses' },
  cancel_subscription: { kind: 'prepare', module: 'subscriptions' },
  set_budget: { kind: 'prepare' },
  categorize: { kind: 'prepare' },
  fuel_trip: { kind: 'prepare', module: 'fuel' },
  update_value: { kind: 'prepare', module: 'investments' },
  open_page: { kind: 'open' },
  import_file: { kind: 'open' },
  file_document: { kind: 'open', module: 'documents' },
  bank_guide: { kind: 'open' },
  connect_claude: { kind: 'open', module: 'assistant' },
  ask_claude: { kind: 'claude', module: 'assistant' },
  help: { kind: 'talk' },
  follow_up: { kind: 'talk' },
  out_of_scope: { kind: 'talk' },
} as const satisfies Record<string, Intent>

export type IntentId = keyof typeof INTENTS

export const INTENT_IDS = Object.keys(INTENTS) as readonly IntentId[]

/** What is known of a request, its module included when it has one. */
export function intentOf(id: IntentId): Intent {
  return INTENTS[id]
}
