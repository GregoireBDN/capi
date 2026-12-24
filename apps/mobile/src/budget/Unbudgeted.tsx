import { ChevronRight, CircleHelp } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { UnbudgetedSpendingDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** Categories whose icons are stacked on the row, by the room it has. */
function stacked(width: number) {
  if (width >= 420) return 3
  return width >= 375 ? 2 : 0
}

/**
 * The month's expenses outside any budget as one row at the foot of the page
 * (the owner's « C · Une seule rangée », 2026-12-15): the first categories'
 * icons stacked, the total. A tap opens the list in its panel.
 */
export function Unbudgeted({
  unbudgeted,
  onOpen,
}: {
  unbudgeted: UnbudgetedSpendingDto
  onOpen: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  if (unbudgeted.top.length === 0) return null
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={`Hors budget, ${formatWholeEuros(unbudgeted.totalCents)}, voir`}
        onPress={onOpen}
        style={{
          minHeight: 60,
          gap: 9,
          paddingLeft: 14,
          paddingRight: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={CircleHelp} color={theme.muted} />
        <T
          weight={600}
          numberOfLines={1}
          style={{ marginLeft: 3, flexShrink: 0 }}
        >
          Hors budget
        </T>
        <View style={{ flex: 1 }} />
        {stacked(width) > 0 && (
          <View style={{ flexDirection: 'row' }}>
            {unbudgeted.top.slice(0, stacked(width)).map((row, at) => (
              <Disc
                key={row.categoryId ?? 'none'}
                icon={row.categoryId ? categoryIcon(row.icon) : CircleHelp}
                color={row.color}
                size={28}
                style={{
                  marginLeft: at === 0 ? 0 : -8,
                  borderWidth: 2,
                  borderColor: theme.card,
                }}
              />
            ))}
          </View>
        )}
        <T weight={700} tabular>
          {formatWholeEuros(unbudgeted.totalCents)}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}
