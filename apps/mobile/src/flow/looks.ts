import {
  House,
  PiggyBank,
  Repeat,
  ShoppingCart,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { FlowBlockKey } from '@capi/shared/money-flow'
import { FLOW_BLOCK_TONES } from '@capi/shared/tones'
import type { Tone } from '#/lib/theme'

export const BLOCK_LOOKS: Record<
  FlowBlockKey,
  { tone: Tone; icon: LucideIcon }
> = {
  fixed: { tone: FLOW_BLOCK_TONES.fixed, icon: House },
  subscriptions: { tone: FLOW_BLOCK_TONES.subscriptions, icon: Repeat },
  saved: { tone: FLOW_BLOCK_TONES.saved, icon: PiggyBank },
  everyday: { tone: FLOW_BLOCK_TONES.everyday, icon: ShoppingCart },
  left: { tone: FLOW_BLOCK_TONES.left, icon: Wallet },
}

/** Money taken back keeps its own colour all along its ribbon. */
export const STRONG_SOURCES: ReadonlySet<string> = new Set([
  'reserves',
  'balance',
])
