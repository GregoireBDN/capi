import { ChevronDown } from 'lucide-react-native'
import { ScrollView } from 'react-native'
import { useTheme } from '#/lib/theme'
import { haptic } from '#/lib/haptics'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * What narrows a list, in sight under its search: each pill opens its
 * choices, and turns blue with the one made. Long names slide sideways.
 */
export function FilterPills<TName extends string>({
  pills,
  onOpen,
}: {
  pills: readonly { name: TName; label: string; value?: string }[]
  onOpen: (name: TName) => void
}) {
  const theme = useTheme()
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // To the panel's edges, which cut what slides.
      style={{ marginHorizontal: -18, flexGrow: 0 }}
      contentContainerStyle={{ flexGrow: 1, gap: 8, paddingHorizontal: 18 }}
    >
      {pills.map(({ name, label, value }) => {
        const color = value ? theme.onPrimary : theme.foreground
        return (
          <Press
            key={name}
            accessibilityLabel={value ? `${label} : ${value}` : label}
            onPress={() => {
              haptic.key()
              onOpen(name)
            }}
            style={{
              flexGrow: 1,
              height: 44,
              borderRadius: 22,
              paddingHorizontal: 14,
              gap: 5,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: value ? theme.primary : theme.card,
            }}
          >
            <T
              size={16}
              weight={600}
              color={color}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {value ?? label}
            </T>
            <ChevronDown size={16} color={color} strokeWidth={2.4} />
          </Press>
        )
      })}
    </ScrollView>
  )
}
