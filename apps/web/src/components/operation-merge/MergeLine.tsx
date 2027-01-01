import { ItemRow } from '@capi/ui'
import { formatCents } from '@capi/shared/money'
import { mergeNote } from '@capi/shared/transaction-merge'
import type { MergeKeep, MergeOperation } from '@capi/shared/transaction-merge'
import type { ReactNode } from 'react'
import { MergeDisc } from './MergeDisc'

/** One of the two operations: where it comes from and its day under its name. */
export function MergeLine({
  operation,
  side,
  leading,
}: {
  operation: MergeOperation
  side: MergeKeep
  /** In the disc's place: the mark of a choice. */
  leading?: ReactNode
}) {
  return (
    <ItemRow
      leading={leading ?? <MergeDisc operation={operation} side={side} />}
      title={operation.name}
      wrapTitle
      // The day stays whole when the line wraps.
      subtitle={mergeNote(side, operation.bookingDate).replace(
        /(\d+) /,
        '$1\u00a0',
      )}
      wrapSubtitle
      amount={formatCents(operation.amountCents)}
      className="px-0"
    />
  )
}
