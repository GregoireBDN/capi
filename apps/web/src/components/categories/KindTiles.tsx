import { ChoiceTiles } from '@capi/ui'
import type { ChoiceTileOption } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  Undo2Icon,
} from 'lucide-react'
import type { TransactionKind } from '#/api/types.gen'
import { REFUND_LABEL } from '@capi/shared/refunds'
import type { KindChoice } from '@capi/shared/refunds'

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

/**
 * Money in that gives back something paid (#1834): the expense categories,
 * under its own name. Never a category of its own.
 */
export const REFUND_TILE: ChoiceTileOption<TransactionKind> = {
  value: 'expense',
  label: REFUND_LABEL,
  icon: <Undo2Icon />,
  color: 'var(--chart-3)',
}

/** « Remboursement » whole down to 320px: its column as wide as its name. */
const REFUND_COLUMNS = {
  gridTemplateColumns: 'minmax(0, 1fr) minmax(max-content, 1fr) minmax(0, 1fr)',
}
const KIND_TILES_CLASS =
  'max-[359px]:[&_[data-slot=choice-tile]]:px-0.5 max-[359px]:[&_[data-slot=choice-tile]]:text-[13px]'

/** The kinds over the categories of `CategoryPicker`. */
export function KindTiles({
  offered,
  moneyIn,
  value,
  onValueChange,
}: {
  offered: readonly KindChoice[]
  moneyIn: boolean
  value: TransactionKind
  onValueChange: (kind: TransactionKind) => void
}) {
  return (
    <ChoiceTiles
      aria-label="Type"
      className={KIND_TILES_CLASS}
      style={moneyIn && offered.length === 3 ? REFUND_COLUMNS : undefined}
      options={offered.map((option) =>
        option.refund ? REFUND_TILE : KIND_TILES[option.kind],
      )}
      value={value}
      onValueChange={onValueChange}
    />
  )
}
