import { categoryChoices } from '@capi/shared/category-choices'
import { useQuery } from '@tanstack/react-query'
import { Ellipsis } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { suggestionsQuery } from '#/add/queries'
import type { CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { pale, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * The likeliest categories of an operation, one tap each, in their own
 * colour (the owner, 2026-12-31: all blue but the categories), and « Autre »
 * for every one of them. The web's `CategoryTiles`.
 */
export function CategoryTiles({
  label,
  categoryId,
  moneyIn,
  disabled = false,
  onPick,
  onOther,
}: {
  /** The merchant, as shown: its usual category comes first. */
  label: string
  categoryId: string | null
  moneyIn: boolean
  disabled?: boolean
  onPick: (category: CategoryDto) => void
  /** Opens every category. */
  onOther: () => void
}) {
  const theme = useTheme()
  const kind = moneyIn ? 'income' : 'expense'
  const categories = useQuery(categoriesQuery).data ?? []
  const habits = useQuery(suggestionsQuery(kind)).data
  const choices = categoryChoices({
    label,
    categoryId,
    kind,
    habits,
    categories,
  })
  return (
    <View
      style={{
        alignSelf: 'stretch',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
      }}
    >
      {choices.map((category) => (
        <Tile
          key={category.id}
          name={category.name}
          color={category.color ?? theme.primary}
          icon={categoryIcon(category.icon)}
          disabled={disabled}
          onPress={() => onPick(category)}
        />
      ))}
      <Tile
        name="Autre"
        color={theme.primary}
        icon={Ellipsis}
        disabled={disabled}
        onPress={onOther}
      />
    </View>
  )
}

function Tile({
  name,
  color,
  icon,
  disabled,
  onPress,
}: {
  name: string
  color: string
  icon: LucideIcon
  disabled: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      disabled={disabled}
      accessibilityLabel={name}
      onPress={() => {
        haptic.choice()
        onPress()
      }}
      style={{
        // Two a line, whatever their names.
        flexBasis: '40%',
        flexGrow: 1,
        minHeight: 84,
        gap: 7,
        paddingHorizontal: 6,
        paddingVertical: 9,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.6 : 1,
        backgroundColor: pale(theme.primary, theme.card, theme),
      }}
    >
      <Disc icon={icon} color={color} solid size={38} />
      <T
        size={16}
        weight={600}
        numberOfLines={2}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ textAlign: 'center' }}
      >
        {name}
      </T>
    </Press>
  )
}
