import { ArrowUpDown, Check } from 'lucide-react-native'
import { View } from 'react-native'
import { plural } from '@capi/shared/plural'
import { quoted, ruleName } from '@capi/shared/rules'
import type { NamedRule } from '@capi/shared/rules'
import type { CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'

/**
 * Two rules that catch the same operations (#1187), one card: the winning
 * keyword with a ✓, the other under it, how many operations they share,
 * and « Faire gagner … » to turn it around. On the page and in the panel.
 */
export function Overlap({
  winner,
  loser,
  count,
  categories,
  busy = false,
  disabled = false,
  onPrefer,
}: {
  winner: NamedRule
  loser: NamedRule
  count: number
  categories: readonly CategoryDto[]
  busy?: boolean
  disabled?: boolean
  /** « Faire gagner » the loser; none, no key. */
  onPrefer?: () => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View
        accessible
        accessibilityLabel={`${plural(count, 'opération correspond', 'opérations correspondent')} aussi à la règle ${ruleName(loser, categories)} : ${ruleName(winner, categories)} l’emporte.`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={{ flex: 1, gap: 8 }}>
          <Line rule={winner} categories={categories} wins />
          <Line rule={loser} categories={categories} />
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T size={19} weight={600} tabular>
            {String(count)}
          </T>
          <T size={15} color={theme.muted}>
            op.
          </T>
        </View>
      </View>
      {onPrefer && (
        <Button
          kind="quiet"
          icon={ArrowUpDown}
          label={`Faire gagner ${quoted(loser.labelPattern)}`}
          busy={busy}
          disabled={disabled}
          onPress={() => {
            haptic.key()
            onPrefer()
          }}
        />
      )}
    </Card>
  )
}

/** A rule of an overlap: its category's icon and its keyword, ✓ if it wins. */
function Line({
  rule,
  categories,
  wins = false,
}: {
  rule: NamedRule
  categories: readonly CategoryDto[]
  wins?: boolean
}) {
  const theme = useTheme()
  const category = categories.find((own) => own.id === rule.categoryId)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Disc
        icon={categoryIcon(category?.icon ?? null)}
        color={category?.color ?? null}
        size={30}
      />
      <T
        size={18}
        weight={wins ? 600 : 400}
        color={wins ? undefined : theme.muted}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {rule.labelPattern}
      </T>
      {wins && <Check size={18} color={theme.good} strokeWidth={3} />}
    </View>
  )
}
