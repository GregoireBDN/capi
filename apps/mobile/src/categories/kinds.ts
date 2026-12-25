import { ArrowDownLeft, ArrowUpRight, RotateCw } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { TransactionKind } from '@capi/shared/transaction-labels'

/** A kind's icon, the same as the add panel's switch. */
export const KIND_ICONS: Record<TransactionKind, LucideIcon> = {
  expense: ArrowUpRight,
  income: ArrowDownLeft,
  transfer: RotateCw,
}

/** A kind in one word, for a tile. */
export const KIND_WORDS: Record<TransactionKind, string> = {
  expense: 'Dépense',
  income: 'Revenu',
  transfer: 'Virement',
}
