import type { ReactNode } from 'react'
import { formatCents } from '@capi/shared/money'
import { mergeNote } from '@capi/shared/transaction-merge'
import type { MergeKeep, MergeOperation } from '@capi/shared/transaction-merge'
import { Row } from '#/ui/Row'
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
    <Row
      leading={leading ?? <MergeDisc operation={operation} side={side} />}
      title={operation.name}
      subtitle={mergeNote(side, operation.bookingDate)}
      amount={formatCents(operation.amountCents)}
    />
  )
}
