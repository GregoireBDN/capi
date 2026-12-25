import { fuelCandidates } from '@capi/shared/fuel'
import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** The categories whose expenses fill the pot, one tap each (#963). */
export function FillChoice({
  chosen,
  onToggle,
}: {
  chosen: readonly string[]
  onToggle: (id: string) => void
}) {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  return (
    <Card accessibilityLabel="Pleins" style={{ padding: 7, gap: 3 }}>
      {fuelCandidates(categories.data ?? []).map((category) => {
        const on = chosen.includes(category.id)
        return (
          <Press
            key={category.id}
            sink={0.98}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={category.name}
            onPress={() => {
              haptic.choice()
              onToggle(category.id)
            }}
            style={{
              minHeight: 54,
              borderRadius: radii.control,
              paddingHorizontal: 11,
              gap: 14,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: on
                ? pale(theme.primary, theme.card, theme)
                : 'transparent',
            }}
          >
            <Disc icon={categoryIcon(category.icon)} color={category.color} />
            <T
              size={18}
              weight={on ? 600 : 400}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {category.name}
            </T>
            {on && <Check size={20} color={theme.primary} strokeWidth={3} />}
          </Press>
        )
      })}
    </Card>
  )
}
