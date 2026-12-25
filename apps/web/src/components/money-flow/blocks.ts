import { BLOCK_NAMES, SOURCE_NAMES } from '@capi/shared/money-flow'
import type { MoneyFlowBlockKey, MoneyFlowSourceKey } from '#/api/types.gen'
import { SECTION_COLORS } from '#/components/subscriptions'

/** How each place of the flow is named and coloured (#998). */
export interface FlowLook {
  name: string
  /** The initial in its disc (the Abonnements sections' « Pastilles »). */
  initial: string
  color: string
}

export const SOURCE_LOOKS: Record<MoneyFlowSourceKey, FlowLook> = {
  income: {
    name: SOURCE_NAMES.income,
    initial: 'R',
    color: 'var(--chart-income)',
  },
  reserves: {
    name: SOURCE_NAMES.reserves,
    initial: 'R',
    color: 'var(--chart-5)',
  },
  balance: {
    name: SOURCE_NAMES.balance,
    initial: 'C',
    color: 'var(--chart-expense)',
  },
}

export const BLOCK_LOOKS: Record<MoneyFlowBlockKey, FlowLook> = {
  fixed: { name: BLOCK_NAMES.fixed, initial: 'F', color: SECTION_COLORS.fixed },
  subscriptions: {
    name: BLOCK_NAMES.subscriptions,
    initial: 'A',
    color: SECTION_COLORS.subscription,
  },
  saved: { name: BLOCK_NAMES.saved, initial: 'M', color: 'var(--chart-5)' },
  everyday: {
    name: BLOCK_NAMES.everyday,
    initial: 'Q',
    color: SECTION_COLORS.variable,
  },
  left: { name: BLOCK_NAMES.left, initial: '=', color: 'var(--chart-income)' },
}
