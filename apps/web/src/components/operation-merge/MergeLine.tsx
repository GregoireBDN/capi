import { categoryIconComponent, IconDisc, ItemRow } from '@capi/ui'
import { formatCents } from '@capi/shared/money'
import { mergeNote } from '@capi/shared/transaction-merge'
import type { MergeKeep, MergeOperation } from '@capi/shared/transaction-merge'
import { LandmarkIcon } from 'lucide-react'
import type { ReactNode } from 'react'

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
      subtitle={mergeNote(side, operation.bookingDate)}
      wrapSubtitle
      amount={formatCents(operation.amountCents)}
      className="px-0"
    />
  )
}

function MergeDisc({
  operation,
  side,
}: {
  operation: MergeOperation
  side: MergeKeep
}) {
  // The ink's disc is white in dark: its glyph follows the page.
  if (side === 'bank')
    return (
      <IconDisc
        size="lg"
        color="var(--foreground)"
        className="text-background!"
      >
        <LandmarkIcon />
      </IconDisc>
    )
  const Icon = categoryIconComponent(operation.categoryIcon)
  return (
    <IconDisc size="lg" color={operation.categoryColor ?? 'var(--chart-other)'}>
      <Icon />
    </IconDisc>
  )
}
