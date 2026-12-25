import { Check } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { CategoryIcon } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { NARROW } from './Lines'

/** One proposed line: a target, or a planned income. */
export interface Proposed {
  categoryId: string
  name: string
  icon: CategoryIcon | null
  color: string | null
  suggestedCents: number
}

const BOX = 28

/**
 * A proposed line (the owner's « Avant puis après », 2026-12-24): its tick,
 * its category, the amount in effect in grey, an arrow, the proposed one in
 * bold. The whole row ticks; no bar, no detail, nothing to type.
 */
export function ProposalRow({
  item,
  kept,
  currentCents,
  onToggle,
}: {
  item: Proposed
  kept: boolean
  /** The amount in effect, null when the line has none yet. */
  currentCents: number | null
  onToggle: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const proposed = formatWholeEuros(item.suggestedCents)
  return (
    <Press
      sink={0.98}
      accessibilityRole="checkbox"
      accessibilityLabel={
        currentCents === null
          ? `${item.name}, ${proposed}`
          : `${item.name}, ${formatWholeEuros(currentCents)} aujourd’hui, ${proposed} proposés`
      }
      accessibilityState={{ checked: kept }}
      onPress={() => {
        haptic.key()
        onToggle()
      }}
      style={{
        minHeight: 52,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View
        style={{
          width: BOX,
          height: BOX,
          borderRadius: 9,
          borderWidth: kept ? 0 : 2,
          alignItems: 'center',
          justifyContent: 'center',
          borderColor: theme.muted,
          backgroundColor: kept ? theme.primary : 'transparent',
        }}
      >
        {kept && <Check size={18} color={theme.onPrimary} strokeWidth={3} />}
      </View>
      {/* A small phone keeps the room for the name. */}
      {width > NARROW && (
        <Disc icon={categoryIcon(item.icon)} color={item.color} size={32} />
      )}
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        {item.name}
      </T>
      {currentCents !== null && (
        <T size={15.5} color={theme.muted} tabular style={{ flexShrink: 0 }}>
          {formatWholeEuros(currentCents)} →
        </T>
      )}
      <T weight={700} tabular style={{ flexShrink: 0 }}>
        {proposed}
      </T>
    </Press>
  )
}
