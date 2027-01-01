import { Merge } from 'lucide-react-native'
import { View } from 'react-native'
import { MERGE_WORDS } from '@capi/shared/transaction-merge'
import type { MergeOperation } from '@capi/shared/transaction-merge'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { MergeLine } from './MergeLine'

/**
 * An operation counted twice (the owner's « Les deux lignes ensemble »,
 * 2027-01-01): the planned line over the bank's in one card, « Fusionner »
 * under them. With several bank rows possible, the likeliest is shown and
 * the next page asks which one.
 */
export function MergePair({
  expected,
  bank,
  onMerge,
}: {
  expected: MergeOperation
  bank: MergeOperation
  onMerge: () => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ paddingTop: 4, paddingBottom: 14 }}>
      <MergeLine operation={expected} side="expected" />
      <MergeLine operation={bank} side="bank" />
      <View style={{ paddingHorizontal: 14, paddingTop: 4 }}>
        <Press
          sink={0.98}
          accessibilityLabel={`${MERGE_WORDS.merge} ${expected.name}`}
          onPress={onMerge}
          style={{
            minHeight: 48,
            borderRadius: 24,
            gap: 9,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pale(theme.primary, theme.card, theme),
          }}
        >
          <Merge size={20} color={theme.primary} />
          <T weight={600} color={theme.primary}>
            {MERGE_WORDS.merge}
          </T>
        </Press>
      </View>
    </Card>
  )
}
