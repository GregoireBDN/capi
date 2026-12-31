import type { ChoiceTileOption } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
} from 'lucide-react'
import type { TransactionKind } from '#/api/types.gen'

/** A kind's tile, pastel like a category's: expense orange, income green, transfer blue. */
export const KIND_TILES: Record<
  TransactionKind,
  ChoiceTileOption<TransactionKind>
> = {
  expense: {
    value: 'expense',
    label: 'Dépense',
    icon: <ArrowUpRightIcon />,
    color: 'var(--chart-expense)',
  },
  income: {
    value: 'income',
    label: 'Revenu',
    icon: <ArrowDownLeftIcon />,
    color: 'var(--chart-income)',
  },
  transfer: {
    value: 'transfer',
    label: 'Virement',
    icon: <ArrowLeftRightIcon />,
    color: 'var(--chart-savings)',
  },
}

/** Money in that gives back something paid (#1834), in a list of kinds. */
export const REFUND_COLOR = 'var(--chart-3)'
