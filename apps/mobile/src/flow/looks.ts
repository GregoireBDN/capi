import {
  House,
  PiggyBank,
  Repeat,
  ShoppingCart,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { FlowBlockKey, FlowSourceKey } from '@capi/shared/money-flow'
import type { Tone } from '#/lib/theme'
import { SECTION_TONES } from '#/subscriptions/sections'

/** Each place of the flow in the web app's own colours (#998). */
export const SOURCE_TONES: Record<FlowSourceKey, Tone> = {
  income: 'income',
  reserves: 'chart5',
  balance: 'expense',
}

export const BLOCK_LOOKS: Record<
  FlowBlockKey,
  { tone: Tone; icon: LucideIcon }
> = {
  fixed: { tone: SECTION_TONES.fixed, icon: House },
  subscriptions: { tone: SECTION_TONES.subscription, icon: Repeat },
  saved: { tone: 'chart5', icon: PiggyBank },
  everyday: { tone: SECTION_TONES.variable, icon: ShoppingCart },
  left: { tone: 'income', icon: Wallet },
}

/** Money taken back keeps its own colour all along its ribbon. */
export const STRONG_SOURCES: ReadonlySet<string> = new Set([
  'reserves',
  'balance',
])
