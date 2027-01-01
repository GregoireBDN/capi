import { Landmark, Merge } from 'lucide-react-native'
import { View } from 'react-native'
import type { MergeKeep, MergeOperation } from '@capi/shared/transaction-merge'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'

/** The planned operation's category, or the bank on a disc of the ink. */
export function MergeDisc({
  operation,
  side,
  size = 44,
}: {
  operation: Pick<MergeOperation, 'categoryColor' | 'categoryIcon'>
  side: MergeKeep
  size?: number
}) {
  const theme = useTheme()
  if (side === 'expected')
    return (
      <Disc
        icon={categoryIcon(operation.categoryIcon)}
        color={operation.categoryColor}
        solid
        size={size}
      />
    )
  // The text's own colour, white in dark: its glyph follows the card.
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.foreground,
      }}
    >
      <Landmark size={size * 0.46} color={theme.card} />
    </View>
  )
}

const DUO = 56
const RING = 4

/** The two that become one, side by side: the bank's over the planned. */
export function MergeDuo({ expected }: { expected: MergeOperation }) {
  const theme = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MergeDisc operation={expected} side="expected" size={DUO} />
      {/* A ring of the panel's colour parts them. */}
      <View
        style={{
          padding: RING,
          margin: -RING,
          marginLeft: -14 - RING,
          borderRadius: DUO,
          backgroundColor: theme.background,
        }}
      >
        <MergeDisc operation={expected} side="bank" size={DUO} />
      </View>
    </View>
  )
}

/** Between two cards: what is above becomes what is under. */
export function MergeMark() {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 42,
        height: 42,
        zIndex: 1,
        borderRadius: 21,
        marginVertical: -9,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <Merge size={21} color={theme.onPrimary} />
    </View>
  )
}
