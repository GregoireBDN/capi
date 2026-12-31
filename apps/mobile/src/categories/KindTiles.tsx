import { Undo2 } from 'lucide-react-native'
import { kindChoices } from '@capi/shared/refunds'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { ChoiceTiles } from '#/ui/Choices'
import { KIND_ICONS } from './kinds'

/** « Remboursement » on one line beside two short names. */
const LONG_NAME = 1.45

/**
 * The kind of an operation, over its categories. Money in is a revenue or a
 * refund (#1834): the expense categories, under their own name.
 */
export function KindTiles<TKind extends TransactionKind>({
  value,
  moneyIn,
  kinds,
  onChange,
}: {
  value: TransactionKind
  moneyIn: boolean
  /** The kinds offered; all three without it. */
  kinds?: readonly TKind[]
  onChange: (kind: TKind) => void
}) {
  const choices = kindChoices(moneyIn, kinds)
  return (
    <ChoiceTiles
      options={choices.map(({ kind, label, refund }) => ({
        value: kind,
        label,
        icon: refund ? Undo2 : KIND_ICONS[kind],
        room: refund && choices.length > 2 ? LONG_NAME : 1,
      }))}
      value={value}
      onChange={(kind) => onChange(kind as TKind)}
    />
  )
}
