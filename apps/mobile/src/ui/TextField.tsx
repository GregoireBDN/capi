import { Eye, EyeOff } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { Ref } from 'react'
import { View } from 'react-native'
import type { TextInputInstance, TextInputProps } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { TextInput } from './covered'
import { Press } from './Press'
import { face, LARGEST_TEXT, T } from './T'

const HEIGHT = 56
const KEY = 44

/**
 * A field of its own, outside a card: its icon, what is typed, why it is
 * refused under it. `secret` hides it, with an eye to check it.
 */
export function TextField({
  icon: Icon,
  label,
  value,
  onChange,
  hint,
  error,
  secret = false,
  locked = false,
  ref,
  ...input
}: Omit<
  TextInputProps,
  'value' | 'onChange' | 'onChangeText' | 'placeholder' | 'style'
> & {
  icon: LucideIcon
  label: string
  value: string
  onChange?: (value: string) => void
  /** What it takes, under it. */
  hint?: string
  error?: string | null
  secret?: boolean
  /** Shown, never changed: the email of an invitation. */
  locked?: boolean
  ref?: Ref<TextInputInstance>
}) {
  const theme = useTheme()
  const [seen, setSeen] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          minHeight: HEIGHT,
          borderRadius: radii.control,
          paddingLeft: 16,
          paddingRight: secret ? 6 : 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: theme.control,
        }}
      >
        <View style={{ flexShrink: 0 }}>
          <Icon size={20} color={error ? theme.destructive : theme.muted} />
        </View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={theme.muted}
          value={value}
          onChangeText={onChange}
          editable={!locked}
          secureTextEntry={secret && !seen}
          maxFontSizeMultiplier={LARGEST_TEXT}
          autoCorrect={false}
          {...input}
          style={{
            flex: 1,
            // A browser's field has a width of its own.
            minWidth: 0,
            minHeight: HEIGHT,
            fontSize: 18,
            fontFamily: face(500),
            color: locked ? theme.muted : theme.foreground,
          }}
        />
        {secret && (
          <Press
            accessibilityLabel={
              seen ? 'Masquer le mot de passe' : 'Voir le mot de passe'
            }
            onPress={() => {
              haptic.key()
              setSeen(!seen)
            }}
            style={{
              width: KEY,
              height: KEY,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {seen ? (
              <EyeOff size={20} color={theme.muted} />
            ) : (
              <Eye size={20} color={theme.muted} />
            )}
          </Press>
        )}
      </View>
      {(error ?? hint) && (
        <T
          size={15}
          weight={error ? 500 : 400}
          color={error ? theme.destructive : theme.muted}
          accessibilityRole={error ? 'alert' : undefined}
          style={{ paddingLeft: 16 }}
        >
          {error ?? hint}
        </T>
      )}
    </View>
  )
}
