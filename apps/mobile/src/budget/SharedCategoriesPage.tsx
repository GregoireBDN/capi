import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import type { CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { PanelPage } from '#/ui/PanelPage'

/**
 * The user's own expense categories that fill a shared line: several can be
 * ticked, saved with the key at the panel's foot.
 */
export function SharedCategoriesPage({
  categories,
  picked,
  back,
  onToggle,
}: {
  categories: readonly CategoryDto[]
  picked: readonly string[]
  back: { label: string; onPress: () => void }
  onToggle: (categoryId: string) => void
}) {
  const theme = useTheme()
  return (
    <PanelPage title="Tes catégories" back={back} foot={150}>
      <Card style={{ padding: 7, gap: 3 }}>
        {categories.map((category) => {
          const checked = picked.includes(category.id)
          return (
            <Press
              key={category.id}
              sink={0.98}
              accessibilityRole="checkbox"
              accessibilityLabel={category.name}
              accessibilityState={{ checked }}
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
                backgroundColor: checked
                  ? pale(theme.primary, theme.card, theme)
                  : 'transparent',
              }}
            >
              <Disc
                icon={categoryIcon(category.icon)}
                color={category.color}
                solid={checked}
              />
              <T
                size={18}
                weight={checked ? 600 : 400}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {category.name}
              </T>
              <View style={{ width: 22 }}>
                {checked && (
                  <Check size={22} color={theme.primary} strokeWidth={2.6} />
                )}
              </View>
            </Press>
          )
        })}
      </Card>
    </PanelPage>
  )
}
