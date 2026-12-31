import type { IntentId } from '../intents'

/** What a question may name, and a request narrow its figure to. */
export type Narrowing =
  | 'account'
  | 'category'
  | 'shop'
  | 'person'
  | 'envelope'
  | 'car'
  | 'period'
  /** What no list knows: looked for as it is written. */
  | 'words'

const OPERATIONS: readonly Narrowing[] = [
  'account',
  'category',
  'shop',
  'period',
]

/**
 * What each request does with what a question names. The rest of it changes
 * nothing in the answer: it is said (#1711), never dropped in silence. A
 * request that is not here answers nothing of its own.
 */
export const NARROWED_BY: Partial<Record<IntentId, readonly Narrowing[]>> = {
  spending: OPERATIONS,
  income: OPERATIONS,
  refunds: OPERATIONS,
  search: OPERATIONS,
  balances: ['account', 'period'],
  net_worth: ['period'],
  savings: ['account', 'period'],
  budget: ['category', 'period'],
  forecast: [],
  subscriptions: ['shop', 'category'],
  // What it does not find, it says: « Personne ne s’appelle « Max » ».
  owed: ['person', 'shop'],
  envelopes: ['envelope', 'shop'],
  investments: ['account', 'period'],
  // A coin is no name the user gave: it is looked for apart.
  crypto: ['account', 'period', 'shop'],
  month: ['period'],
  year: ['period'],
  todo: [],
  imports: ['period'],
  // « Impôt », « essence »: what is asked there, no category.
  payslips: ['category', 'period'],
  // Every word is looked for in their titles.
  documents: [
    'account',
    'category',
    'shop',
    'person',
    'envelope',
    'period',
    'words',
  ],
  trips: ['category', 'person', 'period'],
  // « Ma voiture » is its fuel too.
  cars: ['category', 'person', 'car', 'period'],
  overview: [],
}

/**
 * Asked of what the user names in Capi: there, a word it does not know may
 * be another name for one of them (#1712). A coin is Capi's word, a document
 * is found by its title.
 */
export const NAMES_THINGS: ReadonlySet<IntentId> = new Set<IntentId>([
  'spending',
  'income',
  'refunds',
  'search',
  'balances',
  'budget',
  'subscriptions',
  'owed',
  'envelopes',
  'investments',
  'trips',
  'cars',
])
