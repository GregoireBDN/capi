import { Landmark } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { formatCents } from '@capi/shared/money'
import { mergeNote } from '@capi/shared/transaction-merge'
import type { MergeKeep, MergeOperation } from '@capi/shared/transaction-merge'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'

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

function MergeDisc({
  operation,
  side,
}: {
  operation: MergeOperation
  side: MergeKeep
}) {
  const theme = useTheme()
  if (side === 'expected')
    return (
      <Disc
        icon={categoryIcon(operation.categoryIcon)}
        color={operation.categoryColor}
        solid
        size={44}
      />
    )
  // The text's own colour, white in dark: its glyph follows the card.
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.foreground,
      }}
    >
      <Landmark size={20} color={theme.card} />
    </View>
  )
}
