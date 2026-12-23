import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, Switch, TextInput, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from './Disc'
import { face, LARGEST_TEXT, T } from './T'

interface SettingProps {
  icon: LucideIcon
  color: string
  label: string
}

const HEIGHT = 56

/** A line of a form's card: its disc, then what is set. */
export function SettingRow({
  icon,
  color,
  children,
}: Pick<SettingProps, 'icon' | 'color'> & { children: ReactNode }) {
  return (
    <View
      style={{
        minHeight: HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <Disc icon={icon} color={color} />
      {children}
    </View>
  )
}

/** On or off, with the phone's own switch. */
export function SwitchRow({
  label,
  value,
  onChange,
  disabled = false,
  ...look
}: SettingProps & {
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  const theme = useTheme()
  const set = (next: boolean) => {
    haptic.key()
    onChange(next)
  }
  // The whole line answers: the switch alone is under 44 points tall.
  return (
    <Pressable
      accessible={false}
      disabled={disabled}
      onPress={() => set(!value)}
    >
      <SettingRow {...look}>
        <T size={18} style={{ flex: 1 }}>
          {label}
        </T>
        <Switch
          accessibilityLabel={label}
          value={value}
          disabled={disabled}
          trackColor={{ true: theme.primary, false: theme.track }}
          // React Native puts it at the top of its row by itself.
          style={{ alignSelf: 'center' }}
          onValueChange={set}
        />
      </SettingRow>
    </Pressable>
  )
}

/** A few words typed in a line of the card. */
export function TextRow({
  label,
  value,
  onChange,
  maxLength,
  ...look
}: SettingProps & {
  value: string
  onChange: (value: string) => void
  maxLength: number
}) {
  const theme = useTheme()
  return (
    <SettingRow {...look}>
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.muted}
        value={value}
        maxLength={maxLength}
        maxFontSizeMultiplier={LARGEST_TEXT}
        returnKeyType="done"
        onChangeText={onChange}
        style={{
          flex: 1,
          minHeight: HEIGHT,
          fontSize: 18,
          fontFamily: face(400),
          color: theme.foreground,
        }}
      />
    </SettingRow>
  )
}
