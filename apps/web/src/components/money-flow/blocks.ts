import {
  HouseIcon,
  PiggyBankIcon,
  RepeatIcon,
  ShoppingCartIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { BLOCK_NAMES, SOURCE_NAMES } from '@capi/shared/money-flow'
import type { MoneyFlowBlockKey, MoneyFlowSourceKey } from '#/api/types.gen'
import { FLOW_BLOCK_TONES, FLOW_SOURCE_TONES } from '@capi/shared/tones'
import { TONE_COLORS } from '#/components/shared'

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
    color: TONE_COLORS[FLOW_SOURCE_TONES.income],
  },
  reserves: {
    name: SOURCE_NAMES.reserves,
    initial: 'R',
    color: TONE_COLORS[FLOW_SOURCE_TONES.reserves],
  },
  balance: {
    name: SOURCE_NAMES.balance,
    initial: 'C',
    color: TONE_COLORS[FLOW_SOURCE_TONES.balance],
  },
}

export const BLOCK_LOOKS: Record<MoneyFlowBlockKey, FlowLook> = {
  fixed: {
    name: BLOCK_NAMES.fixed,
    initial: 'F',
    color: TONE_COLORS[FLOW_BLOCK_TONES.fixed],
  },
  subscriptions: {
    name: BLOCK_NAMES.subscriptions,
    initial: 'A',
    color: TONE_COLORS[FLOW_BLOCK_TONES.subscriptions],
  },
  saved: {
    name: BLOCK_NAMES.saved,
    initial: 'M',
    color: TONE_COLORS[FLOW_BLOCK_TONES.saved],
  },
  everyday: {
    name: BLOCK_NAMES.everyday,
    initial: 'Q',
    color: TONE_COLORS[FLOW_BLOCK_TONES.everyday],
  },
  left: {
    name: BLOCK_NAMES.left,
    initial: '=',
    color: TONE_COLORS[FLOW_BLOCK_TONES.left],
  },
}

export const BLOCK_ICONS: Record<MoneyFlowBlockKey, LucideIcon> = {
  fixed: HouseIcon,
  subscriptions: RepeatIcon,
  saved: PiggyBankIcon,
  everyday: ShoppingCartIcon,
  left: WalletIcon,
}
