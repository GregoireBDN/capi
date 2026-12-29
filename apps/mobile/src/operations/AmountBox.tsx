import { View } from 'react-native'
import { typedText } from '#/lib/typed-text'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'

/** An amount typed in a line: figures and a comma, on the right. */
export function AmountBox({
  label,
  value,
  tight = false,
  placeholder,
  onChange,
}: {
  label: string
  /** On a small phone: narrower, to leave the name its room. */
  tight?: boolean
  /** What an empty box stands for. */
  placeholder?: string
  value: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: tight ? 98 : 118,
        minHeight: 44,
        borderRadius: radii.control,
        paddingHorizontal: 12,
        gap: 4,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.background,
      }}
    >
      <TextInput
        accessibilityLabel={label}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        keyboardType="decimal-pad"
        maxFontSizeMultiplier={LARGEST_TEXT}
        selectTextOnFocus
        onChangeText={(text) => {
          const amount = text === '' ? '' : typedText(text)
          if (amount !== null) onChange(amount)
        }}
        style={{
          flex: 1,
          // A browser gives a field a width of its own.
          minWidth: 0,
          minHeight: 44,
          textAlign: 'right',
          fontSize: 18,
          fontFamily: face(500),
          fontVariant: ['tabular-nums'],
          color: theme.foreground,
        }}
      />
      <T size={18} color={theme.muted}>
        €
      </T>
    </View>
  )
}

/** Up to this width, a line with an amount drops its disc. */
export const NARROW = 360
