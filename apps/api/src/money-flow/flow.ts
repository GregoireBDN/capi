/**
 * « Où va l'argent » (#998): the pure part. Where a month's money came from
 * (income, reserves taken back, the account's own balance) and where it went
 * (blocks of expenses, money set aside, what is left), in integer cents.
 */

/** Where money comes from, top to bottom. */
export const FLOW_SOURCES = ['income', 'reserves', 'balance'] as const
export type FlowSourceKey = (typeof FLOW_SOURCES)[number]

/** Where money goes, top to bottom. */
export const FLOW_BLOCKS = [
  'fixed',
  'subscriptions',
  'saved',
  'everyday',
  'left',
] as const
export type FlowBlockKey = (typeof FLOW_BLOCKS)[number]

/** The blocks an expense line can fall into. */
export type ExpenseBlock = Extract<
  FlowBlockKey,
  'fixed' | 'subscriptions' | 'everyday'
>

/** The flags of the confirmed recurring debit an expense belongs to. */
export interface ItemFlags {
  isSubscription: boolean
  isFixedCost: boolean
}

/**
 * The block of an expense: its recurring item's section when it has one
 * (the owner's choice on Abonnements, #767), else its category's default
 * (the same default a detection run gives a new item).
 */
export function expenseBlock(
  item: ItemFlags | undefined,
  category: { isSubscription: boolean; isFixed: boolean },
): ExpenseBlock {
  if (item) {
    if (item.isSubscription) return 'subscriptions'
    return item.isFixedCost ? 'fixed' : 'everyday'
  }
  if (category.isSubscription) return 'subscriptions'
  return category.isFixed ? 'fixed' : 'everyday'
}

/** One part of a block: a category, or a kind of saving. */
export interface FlowPart {
  key: string
  amountCents: number
}

/** The month's figures the flow is drawn from. */
export interface FlowInput {
  /** Net income of the month (positive in). */
  incomeCents: number
  /** Net spending per block, then per part (positive out). */
  expenses: Map<ExpenseBlock, Map<string, number>>
  /** Net moved to savings accounts (negative: taken back). */
  movedToSavingsCents: number
  /** Net moved to investments (negative: taken back). */
  movedToInvestmentsCents: number
}

export interface FlowSource {
  key: FlowSourceKey
  amountCents: number
}

export interface FlowBlock {
  key: FlowBlockKey
  amountCents: number
  parts: FlowPart[]
}

export interface Flow {
  sources: FlowSource[]
  blocks: FlowBlock[]
}

/** Parts with money only, biggest first. */
function positiveParts(parts: Map<string, number>): FlowPart[] {
  return [...parts]
    .filter(([, cents]) => cents > 0)
    .map(([key, amountCents]) => ({ key, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents || a.key.localeCompare(b.key))
}

const sum = (parts: FlowPart[]) =>
  parts.reduce((total, part) => total + part.amountCents, 0)

/**
 * Sources and blocks of a month. A refund larger than its category's
 * spending leaves the category out (nothing went there). What is set aside
 * counts per kind (savings, investments): a kind taken back is a source
 * (« Réserves »), never a negative block. When more went out than came in,
 * the difference came from the account itself (`balance`); else it is left.
 * Sources and blocks always add up to the same total.
 */
export function buildFlow(input: FlowInput): Flow {
  const income = Math.max(input.incomeCents, 0)
  const moved = [
    { key: 'savings', amountCents: input.movedToSavingsCents },
    { key: 'investments', amountCents: input.movedToInvestmentsCents },
  ]
  const savedParts = moved.filter((part) => part.amountCents > 0)
  const reserves = -sum(moved.filter((part) => part.amountCents < 0))

  const blocks: FlowBlock[] = []
  const add = (key: FlowBlockKey, parts: FlowPart[]) => {
    const amountCents = sum(parts)
    if (amountCents > 0) blocks.push({ key, amountCents, parts })
  }
  const partsOf = (key: ExpenseBlock) =>
    positiveParts(input.expenses.get(key) ?? new Map())
  add('fixed', partsOf('fixed'))
  add('subscriptions', partsOf('subscriptions'))
  add('saved', savedParts)
  add('everyday', partsOf('everyday'))

  const out = sum(blocks)
  const left = income + reserves - out
  if (left > 0) add('left', [{ key: 'left', amountCents: left }])

  const sources: FlowSource[] = [
    { key: 'income' as const, amountCents: income },
    { key: 'reserves' as const, amountCents: reserves },
    { key: 'balance' as const, amountCents: Math.max(-left, 0) },
  ].filter((source) => source.amountCents > 0)
  return { sources, blocks }
}
