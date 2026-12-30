import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import {
  OVERLAP_WORDS,
  overlapCount,
  overlapSentence,
  quoted,
} from '@capi/shared/rules'
import type { NamedRule } from '@capi/shared/rules'
import type { CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { pale, textOn, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * Two rules that catch the same operations (#1782, « À départager »), one
 * card: how many they share, then the two side by side, each its word over
 * its category. The one that wins is filled with its category's colour and
 * ticked, the other pale: a tap on it makes it win. On the page of the
 * overlaps and in the rule's panel.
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
  /** Makes the loser win; none, its tile is not a key. */
  onPrefer?: () => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 13, gap: 11 }}>
      <T
        size={17}
        color={theme.muted}
        accessibilityLabel={overlapSentence({ winner, loser, count }, categories)}
        style={{ paddingHorizontal: 3 }}
      >
        <T size={17} weight={600} tabular>
          {overlapCount(count)}
        </T>{' '}
        {OVERLAP_WORDS}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
        <Tile rule={winner} categories={categories} wins />
        <Tile
          rule={loser}
          categories={categories}
          busy={busy}
          disabled={disabled}
          onPick={onPrefer}
        />
      </View>
    </Card>
  )
}

/** A rule of an overlap: its word over its category, filled when it wins. */
function Tile({
  rule,
  categories,
  wins = false,
  busy = false,
  disabled = false,
  onPick,
}: {
  rule: NamedRule
  categories: readonly CategoryDto[]
  wins?: boolean
  busy?: boolean
  disabled?: boolean
  onPick?: () => void
}) {
  const theme = useTheme()
  const category = categories.find((own) => own.id === rule.categoryId)
  const color = category?.color ?? theme.muted
  const on = wins ? textOn(color, theme) : theme.foreground
  const Glyph = categoryIcon(category?.icon ?? null)
  const look = {
    flex: 1,
    minHeight: 92,
    gap: 10,
    padding: 12,
    borderRadius: 18,
    justifyContent: 'space-between',
    backgroundColor: wins ? color : pale(color, theme.card, theme),
    opacity: busy || (disabled && !wins) ? 0.6 : 1,
  } as const
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
        <T
          size={17}
          weight={600}
          color={on}
          numberOfLines={3}
          style={{ flex: 1 }}
        >
          {rule.labelPattern}
        </T>
        {wins && (
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on,
            }}
          >
            <Check size={14} color={color} strokeWidth={3.5} />
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <Glyph size={16} color={on} strokeWidth={2} />
        <T size={15.5} color={on} numberOfLines={2} style={{ flex: 1 }}>
          {category?.name ?? 'Catégorie inconnue'}
        </T>
      </View>
    </>
  )
  if (!onPick)
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={look}
      >
        {body}
      </View>
    )
  return (
    <Press
      sink={0.97}
      accessibilityLabel={`Faire gagner ${quoted(rule.labelPattern)}`}
      disabled={disabled}
      onPress={() => {
        haptic.key()
        onPick()
      }}
      style={look}
    >
      {body}
    </Press>
  )
}
