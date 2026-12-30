import { Search as Glass } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT } from '#/ui/T'

const HEIGHT = 50

/**
 * The search above the rules: white as a card straight on the page, like
 * the one of Opérations (the pale fill was lost on the grey).
 */
export function Search({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        paddingHorizontal: 16,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Glass size={20} color={theme.muted} />
      <TextInput
        accessibilityLabel="Chercher une règle"
        placeholder="Chercher"
        placeholderTextColor={theme.muted}
        value={value}
        onChangeText={onChange}
        maxLength={200}
        maxFontSizeMultiplier={LARGEST_TEXT}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={{
          flex: 1,
          minWidth: 0,
          height: HEIGHT,
          fontSize: 18,
          fontFamily: face(400),
          color: theme.foreground,
        }}
      />
    </View>
  )
}
