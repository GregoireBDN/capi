import type {
  MoneyFlowBlockKey,
  MoneyFlowPartDto,
  MoneyFlowSourceKey,
} from '#/api/types.gen'
import { SECTION_COLORS } from '#/components/subscriptions'

/** How each place of the flow is named and coloured (#998). */
export interface FlowLook {
  name: string
  /** The initial in its disc (the Abonnements sections' « Pastilles »). */
  initial: string
  color: string
}

export const SOURCE_LOOKS: Record<MoneyFlowSourceKey, FlowLook> = {
  income: { name: 'Revenus', initial: 'R', color: 'var(--chart-income)' },
  reserves: { name: 'Réserves', initial: 'R', color: 'var(--chart-5)' },
  balance: {
    name: 'Sur le compte',
    initial: 'C',
    color: 'var(--chart-expense)',
  },
}

export const BLOCK_LOOKS: Record<MoneyFlowBlockKey, FlowLook> = {
  fixed: { name: 'Charges fixes', initial: 'F', color: SECTION_COLORS.fixed },
  subscriptions: {
    name: 'Abonnements',
    initial: 'A',
    color: SECTION_COLORS.subscription,
  },
  saved: { name: 'Mis de côté', initial: 'M', color: 'var(--chart-5)' },
  everyday: {
    name: 'Au quotidien',
    initial: 'Q',
    color: SECTION_COLORS.variable,
  },
  left: { name: 'Reste', initial: '=', color: 'var(--chart-income)' },
}

const PART_NAMES: Record<string, string> = {
  savings: 'Épargne',
  investments: 'Placements',
  left: 'Reste',
  uncategorized: 'Sans catégorie',
}

export const partName = (part: MoneyFlowPartDto): string =>
  part.name ??
  (PART_NAMES as Partial<Record<string, string>>)[part.key] ??
  'Sans catégorie'

export const isBlockKey = (key: string): key is MoneyFlowBlockKey =>
  key in BLOCK_LOOKS
