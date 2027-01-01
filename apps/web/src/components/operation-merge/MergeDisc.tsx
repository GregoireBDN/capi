import { categoryIconComponent, IconDisc } from '@capi/ui'
import type { MergeKeep, MergeOperation } from '@capi/shared/transaction-merge'
import { LandmarkIcon } from 'lucide-react'

/** The planned operation's category, or the bank on a disc of the ink. */
export function MergeDisc({
  operation,
  side,
  size = 'lg',
}: {
  operation: Pick<MergeOperation, 'categoryColor' | 'categoryIcon'>
  side: MergeKeep
  size?: 'lg' | 'xl'
}) {
  // The ink's disc is white in dark: its glyph follows the page.
  if (side === 'bank')
    return (
      <IconDisc
        size={size}
        color="var(--foreground)"
        className="text-background!"
      >
        <LandmarkIcon />
      </IconDisc>
    )
  const Icon = categoryIconComponent(operation.categoryIcon)
  return (
    <IconDisc
      size={size}
      color={operation.categoryColor ?? 'var(--chart-other)'}
    >
      <Icon />
    </IconDisc>
  )
}

/** The two that become one, side by side: the bank's over the planned. */
export function MergeDuo({ expected }: { expected: MergeOperation }) {
  return (
    <span aria-hidden className="flex justify-center">
      {/* Cut around the bank's disc, whatever the panel's colour. */}
      <span className="mask-[radial-gradient(circle_at_70px_50%,transparent_32px,black_32.5px)]">
        <MergeDisc operation={expected} side="expected" size="xl" />
      </span>
      <span className="-ml-[14px]">
        <MergeDisc operation={expected} side="bank" size="xl" />
      </span>
    </span>
  )
}
