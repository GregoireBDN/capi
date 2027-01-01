import type { Ref } from 'react'
import { View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { TextInput } from '#/ui/covered'
import { face, T } from '#/ui/T'
import { useTheme } from '#/lib/theme'
import { typedText } from '#/lib/typed-text'

/**
 * An amount typed on the phone's decimal keyboard, as wide as its text (a
 * hidden copy sizes the field). Exact text, never a float.
 */
export function AmountField({
  ref,
  label,
  value,
  onChange,
  size,
  color,
  weight = 700,
  autoFocus = false,
  onFocus,
  maxCents,
  read = (text) => typedText(text, maxCents),
}: {
  ref?: Ref<TextInputInstance>
  /** « Montant », for VoiceOver. */
  label: string
  value: string
  onChange: (value: string) => void
  size: number
  color: string
  /** `figure`: the narrow face of a big figure. */
  weight?: 700 | 'figure'
  autoFocus?: boolean
  onFocus?: () => void
  /** The highest amount typed: the API's own for a payment without it. */
  maxCents?: number
  /** What is typed, kept or refused (null); an amount's own rule without. */
  read?: (text: string) => string | null
}) {
  const theme = useTheme()
  return (
    <View>
      <T
        size={size}
        weight={weight}
        maxFontSizeMultiplier={1}
        style={{ opacity: 0, paddingHorizontal: 3 }}
      >
        {value || '0'}
      </T>
      <TextInput
        ref={ref}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        value={value}
        placeholder="0"
        placeholderTextColor={color}
        keyboardType="decimal-pad"
        maxFontSizeMultiplier={1}
        selectionColor={theme.primary}
        selectTextOnFocus={!autoFocus}
        onFocus={onFocus}
        onChangeText={(text) => {
          const next = read(text)
          if (next !== null) onChange(next)
        }}
        style={{
          fontFamily: face(weight),
          fontSize: size,
          color,
          position: 'absolute',
          top: 0,
          right: -6,
          bottom: 0,
          left: -6,
          padding: 0,
          textAlign: 'center',
          letterSpacing: size * -0.022,
        }}
      />
    </View>
  )
}
