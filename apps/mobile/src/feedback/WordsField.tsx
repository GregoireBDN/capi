import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT } from '#/ui/T'

/** A tester's few words: a white field on the panel, as tall as they are. */
export function WordsField({
  label,
  placeholder,
  value,
  maxLength,
  minHeight = 112,
  onChange,
}: {
  label: string
  placeholder?: string
  value: string
  maxLength: number
  minHeight?: number
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={theme.muted}
      multiline
      // As tall as its words: the page scrolls, or is pulled, never the field.
      scrollEnabled={false}
      value={value}
      maxLength={maxLength}
      maxFontSizeMultiplier={LARGEST_TEXT}
      onChangeText={onChange}
      style={{
        minHeight,
        padding: 18,
        borderRadius: radii.card,
        fontSize: 19,
        fontFamily: face(400),
        textAlignVertical: 'top',
        color: theme.foreground,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    />
  )
}
