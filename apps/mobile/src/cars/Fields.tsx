import { View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { useTheme } from '#/lib/theme'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'

/**
 * A figure typed at the end of a card's line, its unit after it: « 9,5
 * cts/km », « 30 km ». Red while what is typed cannot be read.
 */
export function UnitField({
  label,
  unit,
  value,
  onChange,
  wrong = false,
  whole = false,
  placeholder = '—',
  narrow = false,
  ...input
}: Pick<TextInputProps, 'onBlur' | 'onFocus' | 'maxLength' | 'autoFocus'> & {
  label: string
  unit: string
  value: string
  onChange: (text: string) => void
  wrong?: boolean
  /** No comma on the keyboard: km, an odometer. */
  whole?: boolean
  placeholder?: string
  /** A short figure on a small phone: the label keeps its room. */
  narrow?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 56,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={18} numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={`${label}, ${unit}`}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        value={value}
        keyboardType={whole ? 'number-pad' : 'decimal-pad'}
        returnKeyType="done"
        maxLength={8}
        maxFontSizeMultiplier={LARGEST_TEXT}
        onChangeText={onChange}
        {...input}
        style={{
          // A browser gives a field a width of its own.
          minWidth: 0,
          width: narrow ? 64 : 110,
          minHeight: 56,
          textAlign: 'right',
          fontSize: 19,
          fontFamily: face(600),
          fontVariant: ['tabular-nums'],
          color: wrong ? theme.destructive : theme.foreground,
        }}
      />
      <T size={17} color={theme.muted}>
        {unit}
      </T>
    </View>
  )
}

/** Words typed at the end of a card's line, after their name: « Nom ». */
export function WordsField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string
  value: string
  onChange: (text: string) => void
  placeholder: string
  maxLength: number
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 56,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={18} numberOfLines={1}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        value={value}
        maxLength={maxLength}
        returnKeyType="done"
        maxFontSizeMultiplier={LARGEST_TEXT}
        onChangeText={onChange}
        style={{
          // A browser gives a field a width of its own.
          minWidth: 0,
          flex: 1,
          minHeight: 56,
          textAlign: 'right',
          fontSize: 18,
          fontFamily: face(400),
          color: theme.foreground,
        }}
      />
    </View>
  )
}
